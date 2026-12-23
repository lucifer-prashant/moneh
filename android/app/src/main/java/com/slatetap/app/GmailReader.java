package com.slatetap.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.util.Base64;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.function.BooleanSupplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The only code that touches your mail. It asks Gmail for messages from HDFC Bank's alert address
 * and opens nothing else. It talks to Google directly, and every message it opens is written to a
 * list you can see in Settings.
 */
final class GmailReader {

    static final String SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
    static final String SENDER = "alerts@hdfcbank.bank.in";
    private static final String BASE = "https://gmail.googleapis.com/gmail/v1/users/me/";
    private static final String FILE = "slatetap_mail";
    private static final Pattern ADDRESS = Pattern.compile("<([^<>]+)>\\s*$");
    private static final int MAX_LOG = 3000;
    static final int BACKFILL_MONTHS = 4;
    private static final long OVERLAP_SECONDS = 6 * 60 * 60;

    static final class TokenRejected extends IOException {}

    /** Swapped out in tests. */
    interface Http {
        String get(String url, String token) throws IOException;
    }

    static Http http = GmailReader::download;

    private GmailReader() {}

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(FILE, Context.MODE_PRIVATE);
    }

    static boolean isConnected(Context context) {
        return prefs(context).getLong("since", 0) > 0;
    }

    static String account(Context context) {
        return prefs(context).getString("account", "");
    }

    /** Starts from now. Older emails are opened only if you ask for them, see backfill(). */
    static void connected(Context context, String token) throws IOException, JSONException {
        String email = new JSONObject(http.get(BASE + "profile?fields=emailAddress", token)).optString("emailAddress");
        SharedPreferences prefs = prefs(context);
        SharedPreferences.Editor edit = prefs.edit().putString("account", email).putBoolean("needsSignIn", false);
        if (!isConnected(context)) {
            long now = System.currentTimeMillis() / 1000;
            edit.putLong("since", now).putLong("checked", now);
        }
        edit.commit();
    }

    static void disconnected(Context context) {
        prefs(context).edit().remove("since").remove("checked").remove("account").remove("needsSignIn").remove("backfill").commit();
    }

    /** Opens the bank's new emails, oldest first. Returns how many were new. */
    static synchronized int check(Context context, String token) throws IOException, JSONException {
        SharedPreferences prefs = prefs(context);
        long since = prefs.getLong("since", 0);
        if (since == 0) return 0;
        long started = System.currentTimeMillis() / 1000;
        // Look back a little further than last time, in case an email was slow to arrive.
        long after = Math.max(since, prefs.getLong("checked", since) - OVERLAP_SECONDS);
        int fresh = 0;
        for (String id : find(token, "after:" + after)) {
            if (open(context, token, id, false)) fresh++;
        }
        prefs.edit().putLong("checked", started).commit();
        return fresh;
    }

    /**
     * Opens the bank's emails from the months before Gmail was connected, without notifications.
     * Emails already opened are skipped, so it can stop halfway and carry on later.
     * Returns false if it was stopped.
     */
    static synchronized boolean backfill(Context context, String token, BooleanSupplier stopped)
        throws IOException, JSONException {
        SharedPreferences prefs = prefs(context);
        long since = prefs.getLong("since", 0);
        if (since == 0) return true;
        long from = LocalDate.now().minusMonths(BACKFILL_MONTHS).atStartOfDay(ZoneId.systemDefault()).toEpochSecond();
        List<String> ids = find(token, "after:" + from + " before:" + (since + 1));
        for (int i = 0; i < ids.size(); i++) {
            if (stopped.getAsBoolean()) return false;
            open(context, token, ids.get(i), true);
            if (i % 20 == 19) {
                prefs.edit().putInt("backfillRead", i + 1).putInt("backfillTotal", ids.size()).commit();
                SlateTapPlugin.onCapture();
            }
        }
        prefs.edit().putInt("backfillRead", ids.size()).putInt("backfillTotal", ids.size()).commit();
        return true;
    }

    /** Ids of the bank's emails in a stretch of time, oldest first. */
    private static List<String> find(String token, String when) throws IOException, JSONException {
        List<String> ids = new ArrayList<>();
        String page = "";
        do {
            JSONObject list = new JSONObject(
                http.get(
                    BASE +
                        "messages?maxResults=100&q=" +
                        Uri.encode("from:" + SENDER + " " + when) +
                        (page.isEmpty() ? "" : "&pageToken=" + Uri.encode(page)),
                    token
                )
            );
            JSONArray messages = list.optJSONArray("messages");
            for (int i = 0; messages != null && i < messages.length(); i++) {
                ids.add(messages.getJSONObject(i).getString("id"));
            }
            page = list.optString("nextPageToken");
        } while (!page.isEmpty());
        Collections.reverse(ids);
        return ids;
    }

    /** Returns false if this email was opened before. */
    private static boolean open(Context context, String token, String id, boolean old) throws IOException, JSONException {
        if (CaptureStore.wasSeen(context, "mail:" + id)) return false;
        JSONObject message = new JSONObject(http.get(BASE + "messages/" + Uri.encode(id) + "?format=full", token));
        try {
            read(context, id, message, old);
        } catch (JSONException | RuntimeException e) {
            // One odd email must not hold up the ones after it.
            Log.w("SlateTap", "Could not read an email", e);
            log(context, message.optLong("internalDate", System.currentTimeMillis()), "HDFC email", Payments.UNREADABLE);
        }
        CaptureStore.markSeen(context, "mail:" + id);
        return true;
    }

    private static void read(Context context, String id, JSONObject message, boolean old) throws JSONException {
        JSONObject payload = message.getJSONObject("payload");
        String subject = header(payload, "Subject");
        long at = message.optLong("internalDate", System.currentTimeMillis());
        // Gmail's search is loose, so check the exact address too.
        String result = SENDER.equals(address(header(payload, "From")))
            ? Payments.handle(context, subject + " \n" + body(payload), "mail" + id, at, old)
            : "Skipped, other sender";
        log(context, at, subject, result);
    }

    static String address(String from) {
        Matcher bracketed = ADDRESS.matcher(from);
        return (bracketed.find() ? bracketed.group(1) : from).trim().toLowerCase(Locale.ROOT);
    }

    private static String header(JSONObject payload, String name) {
        JSONArray headers = payload.optJSONArray("headers");
        for (int i = 0; headers != null && i < headers.length(); i++) {
            JSONObject header = headers.optJSONObject(i);
            if (name.equalsIgnoreCase(header.optString("name"))) return header.optString("value");
        }
        return "";
    }

    private static String body(JSONObject payload) {
        // Gmail's preview shows that the plain part can leave out the amount, so prefer the formatted one.
        String html = part(payload, "text/html");
        return html.isEmpty() ? part(payload, "text/plain") : plainText(html);
    }

    private static String part(JSONObject part, String type) {
        if (part.optString("mimeType").equalsIgnoreCase(type)) {
            JSONObject body = part.optJSONObject("body");
            String data = body == null ? "" : body.optString("data");
            if (!data.isEmpty()) return new String(Base64.decode(data, Base64.URL_SAFE), StandardCharsets.UTF_8);
        }
        JSONArray parts = part.optJSONArray("parts");
        for (int i = 0; parts != null && i < parts.length(); i++) {
            String found = part(parts.optJSONObject(i), type);
            if (!found.isEmpty()) return found;
        }
        return "";
    }

    static String plainText(String html) {
        return html
            .replaceAll("(?is)<(style|script|head)\\b.*?</\\1>", " ")
            .replaceAll("(?s)<!--.*?-->", " ")
            .replaceAll("(?s)</?(?:b|i|u|em|strong|span|font|a)\\b[^>]*>", "")
            .replaceAll("(?s)<[^>]+>", " ")
            .replaceAll("(?i)&nbsp;|&#160;|&#xa0;", " ")
            .replace("&#8377;", "₹")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&#39;", "'")
            .replace("&quot;", "\"")
            .replace("&amp;", "&");
    }

    private static void log(Context context, long at, String subject, String result) throws JSONException {
        JSONArray log = log(context);
        boolean unread = Payments.UNREADABLE.equals(result);
        log.put(new JSONObject().put("at", at).put("subject", subject).put("result", result).put("unread", unread));
        while (log.length() > MAX_LOG) log.remove(0);
        prefs(context).edit().putString("log", log.toString()).commit();
    }

    static int unreadable(Context context) {
        JSONArray log = log(context);
        int count = 0;
        for (int i = 0; i < log.length(); i++) if (log.optJSONObject(i).optBoolean("unread")) count++;
        return count;
    }

    static void markLogSeen(Context context) throws JSONException {
        JSONArray log = log(context);
        for (int i = 0; i < log.length(); i++) log.getJSONObject(i).put("unread", false);
        prefs(context).edit().putString("log", log.toString()).commit();
    }

    static JSONArray log(Context context) {
        try {
            return new JSONArray(prefs(context).getString("log", "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    private static String download(String url, String token) throws IOException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        try {
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(20000);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            int status = connection.getResponseCode();
            if (status == 401) throw new TokenRejected();
            if (status != 200) {
                try (InputStream error = connection.getErrorStream()) {
                    throw new IOException("Gmail answered " + status + reason(error));
                }
            }
            try (InputStream in = connection.getInputStream()) {
                return text(in);
            }
        } finally {
            connection.disconnect();
        }
    }

    private static String text(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        for (int n; (n = in.read(buffer)) != -1; ) out.write(buffer, 0, n);
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    private static String reason(InputStream error) {
        try {
            JSONObject body = new JSONObject(text(error));
            return ": " + body.getJSONObject("error").getString("message");
        } catch (IOException | JSONException | NullPointerException e) {
            return "";
        }
    }
}
