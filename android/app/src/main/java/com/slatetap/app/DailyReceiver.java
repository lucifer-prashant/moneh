package com.slatetap.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZonedDateTime;
import org.json.JSONArray;
import org.json.JSONObject;

/** Posts the day's reminders at about 9 in the morning. The app works out which ones are due. */
public class DailyReceiver extends BroadcastReceiver {

    static final String DAILY = "com.slatetap.app.DAILY";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (DAILY.equals(intent.getAction())) {
            String today = LocalDate.now().toString();
            JSONArray reminders = CaptureStore.snapshot(context).optJSONArray("reminders");
            for (int i = 0; reminders != null && i < reminders.length(); i++) {
                JSONObject reminder = reminders.optJSONObject(i);
                if (today.equals(reminder.optString("date"))) Notifier.reminder(context, reminder);
            }
            SafeWidget.refresh(context);
        }
        schedule(context);
    }

    static void schedule(Context context) {
        ZonedDateTime next = ZonedDateTime.now().with(LocalTime.of(9, 0));
        if (!next.isAfter(ZonedDateTime.now())) next = next.plusDays(1);
        PendingIntent intent = PendingIntent.getBroadcast(
            context,
            0,
            new Intent(context, DailyReceiver.class).setAction(DAILY),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        context
            .getSystemService(AlarmManager.class)
            .setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.toInstant().toEpochMilli(), intent);
    }
}
