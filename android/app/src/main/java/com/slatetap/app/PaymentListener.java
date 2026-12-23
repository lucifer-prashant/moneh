package com.slatetap.app;

import android.app.Notification;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.Locale;

/**
 * Notices when Gmail announces an email from HDFC Bank, so it can be fetched right away.
 * The notification leaves out the amount and the payee, so nothing is read from it.
 */
public class PaymentListener extends NotificationListenerService {

    private static final String GMAIL = "com.google.android.gm";

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || !GMAIL.equals(sbn.getPackageName())) return;
        CharSequence sender = sbn.getNotification().extras.getCharSequence(Notification.EXTRA_TITLE);
        if (sender == null || !sender.toString().toLowerCase(Locale.ROOT).contains("hdfc")) return;
        MailWorker.checkNow(this);
    }
}
