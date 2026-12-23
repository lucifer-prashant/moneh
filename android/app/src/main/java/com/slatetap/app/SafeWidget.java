package com.slatetap.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import java.time.LocalDate;

/** The home screen widget: what is safe to spend today, and a button to add an expense. */
public class SafeWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        manager.updateAppWidget(ids, build(context));
    }

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        if (manager == null) return;
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, SafeWidget.class));
        if (ids != null && ids.length > 0) manager.updateAppWidget(ids, build(context));
    }

    static RemoteViews build(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_safe);
        String label = "Safe to spend today";
        String value;
        int color = 0xFFFFFFFF;
        if (CaptureStore.snapshot(context).optBoolean("locked")) {
            value = "Locked";
        } else {
            Double safe = CaptureStore.safeToday(context, LocalDate.now());
            if (safe == null) {
                value = "Set salary";
            } else if (safe < 0) {
                label = "Over for today";
                value = CaptureStore.money(context, Math.ceil(-safe));
                color = 0xFFFDA4AF;
            } else {
                value = CaptureStore.money(context, Math.floor(safe));
            }
        }
        views.setTextViewText(R.id.widget_label, label);
        views.setTextViewText(R.id.widget_value, value);
        views.setTextColor(R.id.widget_value, color);
        views.setOnClickPendingIntent(R.id.widget_root, open(context, "month"));
        views.setOnClickPendingIntent(R.id.widget_add, open(context, "add"));
        return views;
    }

    private static PendingIntent open(Context context, String screen) {
        Intent intent = new Intent(context, MainActivity.class)
            .putExtra(SlateTapPlugin.EXTRA_OPEN, screen)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(
            context,
            screen.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
