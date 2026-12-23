package com.slatetap.app;

import android.content.Context;
import android.util.Log;
import androidx.annotation.NonNull;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;
import com.google.android.gms.tasks.Tasks;
import java.io.IOException;
import java.util.List;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.json.JSONException;

/** Checks for new bank emails: every 15 minutes, and whenever the app opens. */
public class MailWorker extends Worker {

    private static final String PERIODIC = "mail";
    private static final String NOW = "mail-now";
    private static final String BACKFILL = "mail-backfill";
    private static final int MAX_ATTEMPTS = 5;

    public MailWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    static AuthorizationRequest request() {
        return AuthorizationRequest.builder().setRequestedScopes(List.of(new Scope(GmailReader.SCOPE))).build();
    }

    static void start(Context context) {
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            PERIODIC,
            ExistingPeriodicWorkPolicy.KEEP,
            new PeriodicWorkRequest.Builder(MailWorker.class, 15, TimeUnit.MINUTES).setConstraints(online()).build()
        );
    }

    static void checkNow(Context context) {
        if (!GmailReader.isConnected(context)) return;
        WorkManager.getInstance(context).enqueueUniqueWork(
            NOW,
            ExistingWorkPolicy.APPEND_OR_REPLACE,
            new OneTimeWorkRequest.Builder(MailWorker.class)
                .setConstraints(online())
                .setBackoffCriteria(BackoffPolicy.LINEAR, 15, TimeUnit.SECONDS)
                .build()
        );
    }

    /** Reads the months before Gmail was connected, once. */
    static void backfill(Context context) {
        if (!GmailReader.isConnected(context)) return;
        GmailReader.prefs(context).edit().putString("backfill", "running").putInt("backfillRead", 0).putInt("backfillTotal", 0).commit();
        WorkManager.getInstance(context).enqueueUniqueWork(
            BACKFILL,
            ExistingWorkPolicy.KEEP,
            new OneTimeWorkRequest.Builder(MailWorker.class)
                .setInputData(new Data.Builder().putBoolean(BACKFILL, true).build())
                .setConstraints(online())
                .setBackoffCriteria(BackoffPolicy.LINEAR, 15, TimeUnit.SECONDS)
                .build()
        );
    }

    static void stop(Context context) {
        WorkManager.getInstance(context).cancelUniqueWork(BACKFILL);
        WorkManager.getInstance(context).cancelUniqueWork(PERIODIC);
        WorkManager.getInstance(context).cancelUniqueWork(NOW);
    }

    private static Constraints online() {
        return new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
    }

    @NonNull
    @Override
    public Result doWork() {
        Result result = check();
        // Refreshes "Last checked" if the app is open.
        SlateTapPlugin.onCapture();
        return result;
    }

    private Result check() {
        Context context = getApplicationContext();
        if (!GmailReader.isConnected(context)) return Result.success();
        try {
            AuthorizationResult access = await(Identity.getAuthorizationClient(context).authorize(request()));
            if (access.hasResolution() || access.getAccessToken() == null) {
                // Google wants you to sign in again, which only works with the app open.
                boolean first = !GmailReader.prefs(context).getBoolean("needsSignIn", false);
                GmailReader.prefs(context).edit().putBoolean("needsSignIn", true).commit();
                if (first) Notifier.reconnect(context);
                if (getInputData().getBoolean(BACKFILL, false)) GmailReader.prefs(context).edit().remove("backfill").commit();
                return Result.success();
            }
            try {
                if (!getInputData().getBoolean(BACKFILL, false)) {
                    GmailReader.check(context, access.getAccessToken());
                } else if (GmailReader.backfill(context, access.getAccessToken(), this::isStopped)) {
                    GmailReader.prefs(context).edit().putString("backfill", "done").commit();
                } else {
                    return Result.retry();
                }
            } catch (GmailReader.TokenRejected e) {
                await(
                    Identity.getAuthorizationClient(context).clearToken(
                        ClearTokenRequest.builder().setToken(access.getAccessToken()).build()
                    )
                );
                return retry();
            }
            GmailReader.prefs(context).edit().putBoolean("needsSignIn", false).putString("error", "").commit();
            return Result.success();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return Result.retry();
        } catch (IOException | JSONException | ExecutionException | TimeoutException e) {
            Log.w("SlateTap", "Could not check for bank emails", e);
            GmailReader.prefs(context).edit().putString("error", String.valueOf(e.getMessage())).commit();
            return retry();
        }
    }

    private Result retry() {
        if (getRunAttemptCount() < MAX_ATTEMPTS) return Result.retry();
        // Gives the button back, so it can be started again. It carries on where it stopped.
        if (getInputData().getBoolean(BACKFILL, false)) GmailReader.prefs(getApplicationContext()).edit().remove("backfill").commit();
        return Result.success();
    }

    private static <T> T await(com.google.android.gms.tasks.Task<T> task)
        throws ExecutionException, InterruptedException, TimeoutException {
        return Tasks.await(task, 30, TimeUnit.SECONDS);
    }
}
