package com.slatetap.app;

import android.Manifest;
import android.accounts.Account;
import android.appwidget.AppWidgetManager;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.auth.api.identity.RevokeAccessRequest;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.io.IOException;
import java.lang.ref.WeakReference;
import java.util.List;
import org.json.JSONException;

/** Connects the web app to payment capture, the widget and reminders. */
@CapacitorPlugin(
    name = "SlateTap",
    permissions = @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
)
public class SlateTapPlugin extends Plugin {

    static final String EXTRA_OPEN = "slatetap.open";
    private static WeakReference<SlateTapPlugin> current = new WeakReference<>(null);
    private ActivityResultLauncher<IntentSenderRequest> signIn;
    private String signInCall;

    @Override
    public void load() {
        current = new WeakReference<>(this);
        signIn = bridge.registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), this::onSignIn);
        Notifier.createChannels(getContext());
        if (GmailReader.isConnected(getContext())) MailWorker.start(getContext());
        announceScreen(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        announceScreen(intent);
    }

    private void announceScreen(Intent intent) {
        String screen = intent == null ? null : intent.getStringExtra(EXTRA_OPEN);
        if (screen == null) return;
        intent.removeExtra(EXTRA_OPEN);
        notifyListeners("open", new JSObject().put("screen", screen), true);
    }

    static void onCapture() {
        SlateTapPlugin plugin = current.get();
        if (plugin != null) plugin.notifyListeners("capture", new JSObject());
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context context = getContext();
        call.resolve(
            new JSObject()
                .put("access", NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.getPackageName()))
                .put("notifications", NotificationManagerCompat.from(context).areNotificationsEnabled())
                .put("gmail", GmailReader.isConnected(context))
                .put("account", GmailReader.account(context))
                .put("needsSignIn", GmailReader.prefs(context).getBoolean("needsSignIn", false))
                .put("unreadable", GmailReader.unreadable(context))
                .put("error", GmailReader.prefs(context).getString("error", ""))
                .put("checked", GmailReader.prefs(context).getLong("checked", 0) * 1000)
        );
    }

    @PluginMethod
    public void openAccessSettings(PluginCall call) {
        Intent list = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                getActivity().startActivity(
                    new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS).putExtra(
                        Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,
                        new ComponentName(getContext(), PaymentListener.class).flattenToString()
                    )
                );
            } else {
                getActivity().startActivity(list);
            }
        } catch (ActivityNotFoundException | SecurityException e) {
            getActivity().startActivity(list);
        }
        call.resolve();
    }

    @PluginMethod
    public void askForNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || getPermissionState("notifications") == PermissionState.GRANTED) {
            call.resolve();
        } else {
            requestPermissionForAlias("notifications", call, "onNotificationsAnswer");
        }
    }

    @PermissionCallback
    private void onNotificationsAnswer(PluginCall call) {
        call.resolve();
    }

    /** Opens Google's own sign-in. The app never sees a password. */
    @PluginMethod
    public void connectGmail(PluginCall call) {
        Identity.getAuthorizationClient(getActivity())
            .authorize(MailWorker.request())
            .addOnSuccessListener(result -> {
                if (result.hasResolution() && result.getPendingIntent() != null) {
                    bridge.saveCall(call);
                    signInCall = call.getCallbackId();
                    signIn.launch(new IntentSenderRequest.Builder(result.getPendingIntent().getIntentSender()).build());
                } else {
                    finishConnecting(call, result.getAccessToken());
                }
            })
            .addOnFailureListener(e -> call.reject(problem(e)));
    }

    private void onSignIn(ActivityResult answer) {
        PluginCall call = signInCall == null ? null : bridge.getSavedCall(signInCall);
        signInCall = null;
        if (call == null) return;
        bridge.releaseCall(call);
        try {
            finishConnecting(
                call,
                Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(answer.getData()).getAccessToken()
            );
        } catch (ApiException e) {
            call.reject(problem(e));
        }
    }

    private void finishConnecting(PluginCall call, String token) {
        if (token == null) {
            call.reject("Google did not give access");
            return;
        }
        Context context = getContext();
        bridge.execute(() -> {
            try {
                GmailReader.connected(context, token);
                MailWorker.start(context);
                MailWorker.checkNow(context);
                call.resolve();
            } catch (IOException | JSONException e) {
                call.reject(e.getMessage());
            }
        });
    }

    private static String problem(Exception e) {
        int code = e instanceof ApiException ? ((ApiException) e).getStatusCode() : 0;
        if (code == CommonStatusCodes.CANCELED) return "Sign-in was cancelled";
        if (code == CommonStatusCodes.DEVELOPER_ERROR) return "Google does not recognise this app yet. Check the package name and SHA-1 in Google Cloud.";
        return "Google sign-in failed: " + e.getMessage();
    }

    @PluginMethod
    public void disconnectGmail(PluginCall call) {
        Context context = getContext();
        MailWorker.stop(context);
        String account = GmailReader.account(context);
        GmailReader.disconnected(context);
        if (account.isEmpty()) {
            call.resolve(new JSObject().put("revoked", false));
            return;
        }
        Identity.getAuthorizationClient(getActivity())
            .revokeAccess(
                RevokeAccessRequest.builder()
                    .setAccount(new Account(account, "com.google"))
                    .setScopes(List.of(new Scope(GmailReader.SCOPE)))
                    .build()
            )
            .addOnCompleteListener(task -> call.resolve(new JSObject().put("revoked", task.isSuccessful())));
    }

    @PluginMethod
    public void checkMail(PluginCall call) {
        MailWorker.checkNow(getContext());
        call.resolve();
    }

    /** Every email the app has opened. */
    @PluginMethod
    public void mailLog(PluginCall call) throws JSONException {
        call.resolve(new JSObject().put("emails", new JSArray(GmailReader.log(getContext()).toString())));
        GmailReader.markLogSeen(getContext());
    }

    @PluginMethod
    public void addWidget(PluginCall call) {
        AppWidgetManager manager = getContext().getSystemService(AppWidgetManager.class);
        boolean asked =
            manager.isRequestPinAppWidgetSupported() &&
            manager.requestPinAppWidget(new ComponentName(getContext(), SafeWidget.class), null, null);
        call.resolve(new JSObject().put("asked", asked));
    }

    @PluginMethod
    public void pending(PluginCall call) throws JSONException {
        call.resolve(new JSObject().put("ops", new JSArray(CaptureStore.ops(getContext()).toString())));
    }

    /** Stores what the Android side needs, and drops the entries the app has read. */
    @PluginMethod
    public void sync(PluginCall call) {
        JSObject snapshot = call.getObject("snapshot");
        if (snapshot != null) CaptureStore.saveSnapshot(getContext(), snapshot);
        Long read = call.getLong("readUpTo");
        if (read != null) CaptureStore.removeUpTo(getContext(), read);
        SafeWidget.refresh(getContext());
        DailyReceiver.schedule(getContext());
        call.resolve();
    }

    /** Clears a payment's notification once it has been dealt with in the app. */
    @PluginMethod
    public void dismiss(PluginCall call) {
        String id = call.getString("id");
        if (id != null) Notifier.cancel(getContext(), id);
        call.resolve();
    }
}
