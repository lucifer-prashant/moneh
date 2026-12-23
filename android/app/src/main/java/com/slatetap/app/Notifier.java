package com.slatetap.app;

import android.annotation.SuppressLint;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONArray;
import org.json.JSONObject;

final class Notifier {

    static final String PAYMENTS = "payments";
    static final String REMINDERS = "reminders";
    static final String HEADS_UP = "headsup";
    private static final int ID = 1;
    private static final long SAVED_FOR_MS = 10 * 60 * 1000;

    private Notifier() {}

    static void createChannels(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        NotificationChannel payments = new NotificationChannel(PAYMENTS, "Payments", NotificationManager.IMPORTANCE_HIGH);
        // Gmail has already made a sound for the same payment.
        payments.setSound(null, null);
        payments.enableVibration(false);
        manager.createNotificationChannel(payments);
        manager.createNotificationChannel(
            new NotificationChannel(REMINDERS, "Bills and payday", NotificationManager.IMPORTANCE_DEFAULT)
        );
        manager.createNotificationChannel(
            new NotificationChannel(HEADS_UP, "Heads-up alerts", NotificationManager.IMPORTANCE_DEFAULT)
        );
    }

    static void saved(Context context, JSONObject payment, String categoryId) {
        String id = payment.optString("id");
        NotificationCompat.Builder builder = builder(context, PAYMENTS, "history")
            .setContentTitle(
                CaptureStore.money(context, payment.optDouble("amount")) + " " + CaptureStore.categoryName(context, categoryId) + " saved"
            )
            .setContentText(displayName(context, payment))
            .setTimeoutAfter(SAVED_FOR_MS)
            .addAction(0, "Undo", action(context, payment, ActionReceiver.UNDO, null, 0));
        post(context, id, builder);
    }

    static void ask(Context context, JSONObject payment) {
        String id = payment.optString("id");
        String name = displayName(context, payment);
        boolean hasAmount = payment.has("amount");
        NotificationCompat.Builder builder = builder(context, PAYMENTS, "sort").setContentTitle(
            hasAmount
                ? CaptureStore.money(context, payment.optDouble("amount")) + (name.isEmpty() ? " paid" : " to " + name)
                : "New HDFC payment"
        );
        builder.setContentText(hasAmount ? "What was it for?" : "Tap to add the amount");
        JSONArray categories = CaptureStore.snapshot(context).optJSONArray("categories");
        for (int i = 0; hasAmount && categories != null && i < Math.min(3, categories.length()); i++) {
            JSONObject category = categories.optJSONObject(i);
            builder.addAction(
                0,
                category.optString("name"),
                action(context, payment, ActionReceiver.CATEGORY, category.optString("id"), i + 1)
            );
        }
        post(context, id, builder);
    }

    static void autopayAdded(Context context, String id, String payee, double amount) {
        post(
            context,
            id,
            builder(context, PAYMENTS, "bills")
                .setContentTitle(payee + " autopay added to Bills")
                .setContentText(CaptureStore.money(context, amount) + " a month")
        );
    }

    static void reminder(Context context, JSONObject reminder) {
        post(
            context,
            reminder.optString("id"),
            builder(context, REMINDERS, reminder.optString("open", "bills"))
                .setContentTitle(reminder.optString("title"))
                .setContentText(reminder.optString("text"))
        );
    }

    static void headsUp(Context context, String id, String title, String text) {
        post(context, id, builder(context, HEADS_UP, "month").setContentTitle(title).setContentText(text));
    }

    static void reconnect(Context context) {
        post(
            context,
            "reconnect",
            builder(context, REMINDERS, "settings").setContentTitle("Reconnect Gmail").setContentText("Payments are not being added")
        );
    }

    static void cancel(Context context, String id) {
        NotificationManagerCompat.from(context).cancel(id, ID);
    }

    /** The name you gave this payee, or the one from the email. */
    private static String displayName(Context context, JSONObject payment) {
        JSONObject payees = CaptureStore.snapshot(context).optJSONObject("payees");
        JSONObject payee = payees == null ? null : payees.optJSONObject(payment.optString("key"));
        String name = payee == null ? "" : payee.optString("name");
        return name.isEmpty() ? payment.optString("payee") : name;
    }

    private static NotificationCompat.Builder builder(Context context, String channel, String screen) {
        Intent open = new Intent(context, MainActivity.class)
            .putExtra(SlateTapPlugin.EXTRA_OPEN, screen)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return new NotificationCompat.Builder(context, channel)
            .setSmallIcon(R.drawable.ic_stat_slatetap)
            .setColor(0xFF10B981)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setPriority(channel.equals(PAYMENTS) ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
            .setAutoCancel(true)
            .setContentIntent(
                PendingIntent.getActivity(
                    context,
                    screen.hashCode(),
                    open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                )
            );
    }

    private static PendingIntent action(Context context, JSONObject payment, String action, String categoryId, int slot) {
        String id = payment.optString("id");
        Intent intent = new Intent(context, ActionReceiver.class)
            .setAction(action)
            .putExtra(ActionReceiver.EXTRA_ID, id)
            .putExtra(ActionReceiver.EXTRA_CATEGORY, categoryId)
            .putExtra(ActionReceiver.EXTRA_KEY, payment.optString("key"))
            .putExtra(ActionReceiver.EXTRA_AMOUNT, payment.optDouble("amount", 0));
        return PendingIntent.getBroadcast(
            context,
            id.hashCode() * 31 + slot,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    @SuppressLint("MissingPermission")
    private static void post(Context context, String id, NotificationCompat.Builder builder) {
        NotificationManagerCompat manager = NotificationManagerCompat.from(context);
        if (!manager.areNotificationsEnabled()) return;
        createChannels(context);
        manager.notify(id, ID, builder.build());
    }
}
