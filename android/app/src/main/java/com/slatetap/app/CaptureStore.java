package com.slatetap.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collections;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Holds what happened while the app was closed, until the app reads it.
 *
 * The web app owns all the data. It writes a snapshot here with what the Android side needs, and
 * the Android side only ever adds entries to a list, so neither can overwrite the other.
 */
final class CaptureStore {

    private static final String FILE = "slatetap_capture";
    private static final String OPS = "ops";
    private static final String SEEN = "seen";
    private static final String SNAPSHOT = "snapshot";
    private static final int MAX_SEEN = 8000;
    private static final Object LOCK = new Object();

    private CaptureStore() {}

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    private static JSONArray array(Context context, String key) {
        try {
            return new JSONArray(prefs(context).getString(key, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static JSONObject snapshot(Context context) {
        try {
            return new JSONObject(prefs(context).getString(SNAPSHOT, "{}"));
        } catch (JSONException e) {
            return new JSONObject();
        }
    }

    static void saveSnapshot(Context context, JSONObject snapshot) {
        prefs(context).edit().putString(SNAPSHOT, snapshot.toString()).commit();
    }

    static JSONArray ops(Context context) {
        synchronized (LOCK) {
            return array(context, OPS);
        }
    }

    /** Adds an entry and gives it a number, so the app can say which entries it has read. */
    static void append(Context context, JSONObject op) throws JSONException {
        synchronized (LOCK) {
            SharedPreferences prefs = prefs(context);
            long next = prefs.getLong("next", 1);
            op.put("seq", next);
            JSONArray ops = array(context, OPS);
            ops.put(op);
            prefs.edit().putString(OPS, ops.toString()).putLong("next", next + 1).commit();
        }
        // Old payments come by the hundred, and the app is told about them in batches.
        if (op.optBoolean("old")) return;
        SlateTapPlugin.onCapture();
        SafeWidget.refresh(context);
    }

    static void removeUpTo(Context context, long seq) {
        synchronized (LOCK) {
            JSONArray kept = new JSONArray();
            JSONArray ops = array(context, OPS);
            for (int i = 0; i < ops.length(); i++) {
                JSONObject op = ops.optJSONObject(i);
                if (op != null && op.optLong("seq") > seq) kept.put(op);
            }
            prefs(context).edit().putString(OPS, kept.toString()).commit();
        }
    }

    static boolean wasSeen(Context context, String id) {
        JSONArray seen = array(context, SEEN);
        for (int i = 0; i < seen.length(); i++) if (id.equals(seen.optString(i))) return true;
        return false;
    }

    /** Returns true only the first time an id is seen. */
    static boolean markSeen(Context context, String id) {
        synchronized (LOCK) {
            if (wasSeen(context, id)) return false;
            JSONArray seen = array(context, SEEN).put(id);
            while (seen.length() > MAX_SEEN) seen.remove(0);
            prefs(context).edit().putString(SEEN, seen.toString()).commit();
            return true;
        }
    }

    /** The category to file this under without asking, or null to ask. */
    static String knownCategory(Context context, String key, double amount) {
        if (key.isEmpty()) return null;
        // Everyone this could be: what the app knows, then what was picked from notifications since.
        Map<String, JSONObject> known = new LinkedHashMap<>();
        JSONObject payees = snapshot(context).optJSONObject("payees");
        if (payees != null) {
            for (Iterator<String> keys = payees.keys(); keys.hasNext(); ) {
                String other = keys.next();
                if (PaymentParser.samePayee(other, key)) known.put(other, payees.optJSONObject(other));
            }
        }
        JSONArray ops = ops(context);
        for (int i = 0; i < ops.length(); i++) {
            JSONObject op = ops.optJSONObject(i);
            String other = op.optString("key");
            if (!"category".equals(op.optString("op")) || !PaymentParser.samePayee(other, key)) continue;
            JSONObject before = known.get(other);
            double max = Math.max(before == null ? 0 : before.optDouble("max", 0), op.optDouble("amount", 0));
            try {
                known.put(
                    other,
                    new JSONObject()
                        .put("categoryId", op.optString("categoryId"))
                        .put("ask", before != null && before.optBoolean("ask"))
                        .put("max", max)
                );
            } catch (JSONException e) {
                return null;
            }
        }
        if (known.containsKey(key)) known.keySet().retainAll(Collections.singleton(key));
        String categoryId = null;
        double usual = 0;
        for (JSONObject payee : known.values()) {
            String its = payee.optString("categoryId");
            // Ask when the ones it could be are filed differently.
            if (payee.optBoolean("ask") || (categoryId != null && !categoryId.equals(its))) return null;
            categoryId = its;
            usual = Math.max(usual, payee.optDouble("max", 0));
        }
        if (categoryId == null || categoryId.isEmpty() || categoryName(context, categoryId) == null) return null;
        // ₹2,000 to the chai stall is worth a question.
        return amount > 500 && amount > usual * 3 ? null : categoryId;
    }

    static String categoryName(Context context, String id) {
        JSONArray categories = snapshot(context).optJSONArray("categories");
        for (int i = 0; categories != null && i < categories.length(); i++) {
            JSONObject category = categories.optJSONObject(i);
            if (id.equals(category.optString("id"))) return category.optString("name");
        }
        return null;
    }

    static String money(Context context, double amount) {
        JSONObject snapshot = snapshot(context);
        NumberFormat format = NumberFormat.getInstance(Locale.forLanguageTag(snapshot.optString("locale", "en-IN")));
        boolean whole = amount == Math.rint(amount);
        format.setMinimumFractionDigits(whole ? 0 : 2);
        format.setMaximumFractionDigits(whole ? 0 : 2);
        return snapshot.optString("currency", "₹") + format.format(amount);
    }

    /** Today's safe-to-spend number, or null when there is no salary or budget to work from. */
    static Double safeToday(Context context, LocalDate today) {
        JSONObject plan = snapshot(context).optJSONObject("plan");
        if (plan == null) return null;
        long since = plan.optLong("since", 0);
        double earlier = 0;
        double todays = 0;
        JSONArray ops = ops(context);
        for (int i = 0; i < ops.length(); i++) {
            JSONObject op = ops.optJSONObject(i);
            // An undone payment still left the account. It only goes back to be sorted.
            if (!"payment".equals(op.optString("op")) || op.optLong("at") < since) continue;
            LocalDate day = Instant.ofEpochMilli(op.optLong("at")).atZone(ZoneId.systemDefault()).toLocalDate();
            if (day.isBefore(today)) earlier += op.optDouble("amount", 0);
            else todays += op.optDouble("amount", 0);
        }
        return SafeToSpend.today(
            plan.optDouble("left", 0),
            plan.optDouble("spentToday", 0),
            LocalDate.parse(plan.optString("asOf")),
            LocalDate.parse(plan.optString("payday")),
            today,
            earlier,
            todays
        );
    }
}
