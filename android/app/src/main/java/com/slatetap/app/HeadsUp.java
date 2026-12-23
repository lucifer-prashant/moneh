package com.slatetap.app;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Alerts for payments captured while the app is closed. The app works out last month's totals and
 * bill amounts (makeSnapshot in native.ts), and this only checks whether a new payment passes one.
 */
final class HeadsUp {

    private HeadsUp() {}

    private static JSONObject entry(Context context, String list, String key) {
        JSONObject headsUps = CaptureStore.snapshot(context).optJSONObject("headsUps");
        JSONObject entries = headsUps == null ? null : headsUps.optJSONObject(list);
        return entries == null || key == null || key.isEmpty() ? null : entries.optJSONObject(key);
    }

    /** Call after the payment is in the list of entries. */
    static void category(Context context, String categoryId, double amount) {
        JSONObject pace = entry(context, "categories", categoryId);
        if (pace == null) return;
        double spent = pace.optDouble("spent", 0);
        int count = pace.optInt("count", 0);
        JSONArray ops = CaptureStore.ops(context);
        for (int i = 0; i < ops.length(); i++) {
            JSONObject op = ops.optJSONObject(i);
            if (op.optBoolean("old") || !categoryId.equals(op.optString("categoryId"))) continue;
            spent += op.optDouble("amount", 0);
            count++;
        }
        double last = pace.optDouble("last", 0);
        boolean before = count > 2 && spent - amount > last;
        if (count < 2 || spent <= last || before) return;
        Notifier.headsUp(
            context,
            "heads_" + categoryId,
            CaptureStore.categoryName(context, categoryId) + " is past last month's total",
            CaptureStore.money(context, spent) + " against " + CaptureStore.money(context, last)
        );
    }

    static void bill(Context context, String key, double amount) {
        JSONObject bill = entry(context, "bills", key);
        double was = bill == null ? 0 : bill.optDouble("amount", 0);
        if (was <= 0 || amount <= was) return;
        Notifier.headsUp(
            context,
            "heads_" + key,
            bill.optString("title") + " went up by " + CaptureStore.money(context, amount - was),
            CaptureStore.money(context, was) + " to " + CaptureStore.money(context, amount)
        );
    }
}
