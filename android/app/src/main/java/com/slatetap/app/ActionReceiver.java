package com.slatetap.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;
import org.json.JSONException;
import org.json.JSONObject;

/** The buttons on payment notifications. */
public class ActionReceiver extends BroadcastReceiver {

    static final String CATEGORY = "com.slatetap.app.CATEGORY";
    static final String UNDO = "com.slatetap.app.UNDO";
    static final String EXTRA_ID = "id";
    static final String EXTRA_CATEGORY = "categoryId";
    static final String EXTRA_KEY = "key";
    static final String EXTRA_AMOUNT = "amount";

    @Override
    public void onReceive(Context context, Intent intent) {
        String id = intent.getStringExtra(EXTRA_ID);
        if (id == null) return;
        Notifier.cancel(context, id);
        try {
            JSONObject op = new JSONObject().put("id", id);
            if (UNDO.equals(intent.getAction())) {
                CaptureStore.append(context, op.put("op", "undo"));
            } else if (CATEGORY.equals(intent.getAction())) {
                CaptureStore.append(context, 
                    op
                        .put("op", "category")
                        .put("categoryId", intent.getStringExtra(EXTRA_CATEGORY))
                        // So the next payment to them is known even before the app is opened.
                        .put("key", intent.getStringExtra(EXTRA_KEY))
                        .put("amount", intent.getDoubleExtra(EXTRA_AMOUNT, 0))
                );
                HeadsUp.category(context, intent.getStringExtra(EXTRA_CATEGORY), intent.getDoubleExtra(EXTRA_AMOUNT, 0));
            }
        } catch (JSONException e) {
            Log.w("SlateTap", "Could not store the choice", e);
        }
    }
}
