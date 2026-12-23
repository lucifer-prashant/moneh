package com.slatetap.app;

import android.content.Context;
import java.time.DateTimeException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.json.JSONException;
import org.json.JSONObject;

/** Turns one bank email into something for the app to file. */
final class Payments {

    static final String UNREADABLE = "Could not be read";

    private Payments() {}

    /**
     * Returns a short note on what was done with the email, for the list of emails read.
     *
     * @param old from the months before Gmail was connected, so it is filed without notifications
     */
    static String handle(Context context, String text, String messageId, long at, boolean old) throws JSONException {
        PaymentParser.Result r = PaymentParser.parse(text);
        if (r == null) return PaymentParser.looksUnfamiliar(text) ? UNREADABLE : "Not a payment";
        String id = r.reference.isEmpty() ? messageId : r.reference;
        if (CaptureStore.wasSeen(context, id)) return "Already added";

        JSONObject op = new JSONObject();
        op.put("id", id);
        if (old) op.put("old", true);
        op.put("payee", r.payee);
        op.put("key", PaymentParser.payeeKey(r.payee, r.vpa));
        op.put("card", r.card);
        if (r.amount != null) op.put("amount", r.amount.doubleValue());

        if (r.kind == PaymentParser.Kind.AUTOPAY) {
            if (!r.monthly) return "Autopay, not monthly";
            // Marked as seen only once stored, so a crash in between cannot lose it.
            op.put("op", "autopay");
            op.put("day", r.date != null ? r.date[2] : Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault()).getDayOfMonth());
            CaptureStore.append(context, op);
            CaptureStore.markSeen(context, id);
            if (old) return "Autopay added to Bills";
            Notifier.autopayAdded(context, id, r.payee, r.amount);
            HeadsUp.bill(context, op.getString("key"), r.amount);
            return "Autopay added to Bills";
        }

        op.put("op", "payment");
        op.put("at", paidAt(r.date, at));
        String categoryId = r.amount == null ? null : CaptureStore.knownCategory(context, op.getString("key"), r.amount);
        if (categoryId != null) op.put("categoryId", categoryId);
        CaptureStore.append(context, op);
        CaptureStore.markSeen(context, id);
        if (!old) {
            if (categoryId != null) Notifier.saved(context, op, categoryId);
            else Notifier.ask(context, op);
        }
        if (!old && r.amount != null) {
            if (categoryId != null) HeadsUp.category(context, categoryId, r.amount);
            HeadsUp.bill(context, op.getString("key"), r.amount);
        }
        return r.amount == null
            ? UNREADABLE
            : (CaptureStore.money(context, r.amount) + " " + r.payee).trim();
    }

    /** The email's arrival time, unless the bank says the payment was on an earlier day. */
    private static long paidAt(int[] date, long at) {
        if (date == null) return at;
        ZonedDateTime arrived = Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault());
        try {
            LocalDate paid = LocalDate.of(date[0], date[1], date[2]);
            if (!paid.isBefore(arrived.toLocalDate())) return at;
            return paid.atTime(LocalTime.NOON).atZone(arrived.getZone()).toInstant().toEpochMilli();
        } catch (DateTimeException e) {
            return at;
        }
    }
}
