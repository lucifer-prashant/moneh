package com.slatetap.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.net.Uri;
import android.util.Base64;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;
import androidx.test.core.app.ApplicationProvider;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.Shadows;

/** From an email in a pretend Gmail to the notification, its buttons and the widget. All data is made up. */
@RunWith(RobolectricTestRunner.class)
public class CaptureFlowTest {

    private final Context context = ApplicationProvider.getApplicationContext();
    private final Map<String, String> inbox = new LinkedHashMap<>();
    private final List<String> requests = new ArrayList<>();
    private int reference = 1;

    @Before
    public void setUp() throws Exception {
        GmailReader.http = (url, token) -> {
            requests.add(url);
            try {
                if (url.contains("/profile")) return "{\"emailAddress\":\"me@example.com\"}";
                if (url.contains("messages?")) {
                    JSONArray ids = new JSONArray();
                    // Gmail lists the newest first.
                    List<String> all = new ArrayList<>(inbox.keySet());
                    for (int i = all.size() - 1; i >= 0; i--) ids.put(new JSONObject().put("id", all.get(i)));
                    return new JSONObject().put("messages", ids).toString();
                }
                return inbox.get(Uri.parse(url).getLastPathSegment());
            } catch (org.json.JSONException e) {
                throw new IOException(e);
            }
        };
        JSONArray categories = new JSONArray();
        for (String name : new String[] { "Chai", "Food", "Travel", "Bills" }) {
            categories.put(new JSONObject().put("id", "cat_" + name.toLowerCase()).put("name", name));
        }
        CaptureStore.saveSnapshot(
            context,
            new JSONObject()
                .put("currency", "₹")
                .put("locale", "en-IN")
                .put("categories", categories)
                .put("payees", new JSONObject())
                .put(
                    "plan",
                    new JSONObject()
                        .put("left", 1000)
                        .put("spentToday", 0)
                        .put("asOf", LocalDate.now().toString())
                        .put("payday", LocalDate.now().plusDays(10).toString())
                )
        );
        GmailReader.connected(context, "token");
    }

    private void receive(String id, String from, String html) throws Exception {
        String data = Base64.encodeToString(html.getBytes(StandardCharsets.UTF_8), Base64.URL_SAFE | Base64.NO_WRAP);
        JSONArray headers = new JSONArray()
            .put(new JSONObject().put("name", "From").put("value", from))
            .put(new JSONObject().put("name", "Subject").put("value", "You have done a UPI txn. Check details!"));
        JSONObject payload = new JSONObject()
            .put("mimeType", "multipart/alternative")
            .put("headers", headers)
            .put("parts", new JSONArray().put(new JSONObject().put("mimeType", "text/html").put("body", new JSONObject().put("data", data))));
        inbox.put(id, new JSONObject().put("internalDate", "" + System.currentTimeMillis()).put("payload", payload).toString());
    }

    private void pay(String id, String amount, String name) throws Exception {
        receive(
            id,
            "HDFC Bank InstaAlerts <alerts@hdfcbank.bank.in>",
            "<html><head><style>p{color:red}</style></head><body><p>Dear Customer,</p><td>Rs." + amount +
                " is debited from your account ending 0000 towards VPA ****demo@okbank (" + name + ") on 01-01-26.<br>" +
                "UPI transaction reference no.:&nbsp;" + (100000000000L + reference++) + "</td></body></html>"
        );
    }

    private Notification notification(String id) {
        return Shadows.shadowOf(context.getSystemService(NotificationManager.class)).getNotification(id, 1);
    }

    private String title(Notification n) {
        return n.extras.getCharSequence(Notification.EXTRA_TITLE).toString();
    }

    private void press(Notification n, String label) throws Exception {
        for (Notification.Action a : n.actions) {
            if (!label.contentEquals(a.title)) continue;
            new ActionReceiver().onReceive(context, Shadows.shadowOf(a.actionIntent).getSavedIntent());
            return;
        }
        throw new AssertionError("No button " + label);
    }

    private JSONObject op(int i) {
        return CaptureStore.ops(context).optJSONObject(i);
    }

    @Test
    public void tagOnceThenItIsRemembered() throws Exception {
        pay("a", "20.00", "Mrs ASHA DEMO");
        GmailReader.check(context, "token");
        Notification first = notification("100000000001");
        assertEquals("₹20 to Mrs ASHA DEMO", title(first));
        assertEquals(3, first.actions.length);
        press(first, "Chai");
        assertNull(notification("100000000001"));

        pay("b", "30.00", "ASHA DEMO");
        GmailReader.check(context, "token");
        Notification second = notification("100000000002");
        assertEquals("₹30 Chai saved", title(second));
        assertEquals("cat_chai", op(2).getString("categoryId"));

        press(second, "Undo");
        assertEquals("undo", op(3).getString("op"));
        assertEquals("100000000002", op(3).getString("id"));
    }

    @Test
    public void knowsAPayeeWithAnotherUpiId() throws Exception {
        CaptureStore.saveSnapshot(
            context,
            CaptureStore.snapshot(context).put(
                "payees",
                new JSONObject().put("asha demo|asha@otherbank", new JSONObject().put("categoryId", "cat_chai").put("max", 20))
            )
        );
        assertEquals("cat_chai", CaptureStore.knownCategory(context, "asha demo|demo@okbank", 30));
        assertNull(CaptureStore.knownCategory(context, "ravi demo|demo@okbank", 30));
        assertEquals("zomato", PaymentParser.shopName("zomato media private limited"));
        assertEquals("swiggy instamart", PaymentParser.shopName("swiggy instamart grocery1"));
        assertEquals("the 99", PaymentParser.shopName("the 99"));
        assertTrue(PaymentParser.samePayee("swiggy ltd|a@x", "swiggy|b@y"));
        assertFalse(PaymentParser.samePayee("swiggy ltd|", "swiggy instamart|"));
        JSONObject snapshot = CaptureStore.snapshot(context);
        snapshot.getJSONObject("payees").put("asha demo|x@y", new JSONObject().put("categoryId", "cat_food").put("max", 20));
        CaptureStore.saveSnapshot(context, snapshot);
        assertNull(CaptureStore.knownCategory(context, "asha demo|demo@okbank", 30));
        assertEquals("cat_chai", CaptureStore.knownCategory(context, "asha demo|asha@otherbank", 30));
    }

    @Test
    public void unusualAmountAsks() throws Exception {
        JSONObject snapshot = CaptureStore.snapshot(context);
        snapshot.getJSONObject("payees").put(
            "asha demo|demo@okbank",
            new JSONObject().put("name", "Chai stall").put("categoryId", "cat_chai").put("ask", false).put("max", 40)
        );
        CaptureStore.saveSnapshot(context, snapshot);
        pay("a", "2,000.00", "ASHA DEMO");
        pay("b", "15.50", "ASHA DEMO");
        GmailReader.check(context, "token");
        assertEquals("₹2,000 to Chai stall", title(notification("100000000001")));
        assertFalse(op(0).has("categoryId"));
        assertEquals("₹15.50 Chai saved", title(notification("100000000002")));
    }

    @Test
    public void nothingIsAddedTwice() throws Exception {
        pay("a", "20.00", "ASHA DEMO");
        GmailReader.check(context, "token");
        GmailReader.check(context, "token");
        reference = 1;
        pay("copy", "20.00", "ASHA DEMO");
        GmailReader.check(context, "token");
        assertEquals(1, CaptureStore.ops(context).length());
        assertEquals(1, requests.stream().filter(u -> u.contains("messages/a?")).count());
        assertEquals("Already added", GmailReader.log(context).getJSONObject(1).getString("result"));
    }

    @Test
    public void onlyAsksForTheBankAndChecksTheSender() throws Exception {
        String body = "Rs.900 is debited from your account ending 0000 towards VPA x@okbank (FAKE) on 01-01-26.";
        receive("lookalike", "alerts@hdfcbank.bank.in <someone@example.com>", body);
        receive("subdomain", "<alerts@hdfcbank.bank.in.example.com>", body);
        GmailReader.check(context, "token");
        assertEquals(0, CaptureStore.ops(context).length());
        assertEquals("Skipped, other sender", GmailReader.log(context).getJSONObject(0).getString("result"));
        for (String url : requests) {
            if (url.contains("messages?")) {
                assertTrue(Uri.parse(url).getQueryParameter("q").startsWith("from:alerts@hdfcbank.bank.in after:"));
            }
        }
    }

    @Test
    public void unreadableEmailsAreShownAndDoNotBlockOthers() throws Exception {
        receive("odd", "alerts@hdfcbank.bank.in", "An outward remittance of Rs. 900 was processed.");
        inbox.put("broken", "{}");
        pay("fine", "20.00", "ASHA DEMO");
        GmailReader.check(context, "token");
        assertEquals(2, GmailReader.unreadable(context));
        // The subject says money was paid, so it still goes to be sorted, without an amount.
        assertEquals(2, CaptureStore.ops(context).length());
        assertFalse(op(0).has("amount"));
        assertEquals("New HDFC payment", title(notification("mailodd")));
        assertEquals(20, op(1).getDouble("amount"), 0);
        assertEquals(3, GmailReader.log(context).length());
        GmailReader.markLogSeen(context);
        assertEquals(0, GmailReader.unreadable(context));
    }

    @Test
    public void deletedPaymentDoesNotComeBack() throws Exception {
        pay("a", "20.00", "ASHA DEMO");
        GmailReader.check(context, "token");
        // The app has read it, and you have deleted it there.
        CaptureStore.removeUpTo(context, op(0).getLong("seq"));
        GmailReader.check(context, "token");
        GmailReader.disconnected(context);
        GmailReader.connected(context, "token");
        GmailReader.check(context, "token");
        assertEquals(0, CaptureStore.ops(context).length());
    }

    @Test
    public void headsUpWhenPassingLastMonthAndWhenABillGoesUp() throws Exception {
        JSONObject snapshot = CaptureStore.snapshot(context);
        snapshot.getJSONObject("payees").put(
            "asha demo|demo@okbank",
            new JSONObject().put("name", "Chai stall").put("categoryId", "cat_chai").put("max", 500)
        );
        snapshot.put(
            "headsUps",
            new JSONObject()
                .put("categories", new JSONObject().put("cat_chai", new JSONObject().put("spent", 550).put("count", 4).put("last", 600)))
                .put("bills", new JSONObject().put("demo tv|demo@okbank", new JSONObject().put("title", "Demo TV").put("amount", 199)))
        );
        CaptureStore.saveSnapshot(context, snapshot);
        pay("a", "50.00", "ASHA DEMO");
        GmailReader.check(context, "token");
        assertNull(notification("heads_cat_chai"));
        pay("b", "10.00", "ASHA DEMO");
        GmailReader.check(context, "token");
        assertEquals("Chai is past last month's total", title(notification("heads_cat_chai")));
        // Only once, not on every payment after it.
        Notifier.cancel(context, "heads_cat_chai");
        pay("c", "10.00", "ASHA DEMO");
        pay("d", "249.00", "DEMO TV");
        GmailReader.check(context, "token");
        assertNull(notification("heads_cat_chai"));
        assertEquals("Demo TV went up by ₹50", title(notification("heads_demo tv|demo@okbank")));
    }

    @Test
    public void backfillIsQuietAndCarriesOnAfterAStop() throws Exception {
        for (int i = 0; i < 5; i++) pay("old" + i, "20.00", "ASHA DEMO");
        requests.clear();
        assertFalse(GmailReader.backfill(context, "token", () -> CaptureStore.ops(context).length() == 2));
        assertEquals(2, CaptureStore.ops(context).length());
        assertTrue(GmailReader.backfill(context, "token", () -> false));
        assertEquals(5, CaptureStore.ops(context).length());
        assertTrue(op(0).getBoolean("old"));
        assertEquals(5, GmailReader.log(context).length());
        assertEquals(5, requests.stream().filter(u -> u.contains("format=full")).count());
        assertEquals(0, Shadows.shadowOf(context.getSystemService(NotificationManager.class)).size());

        String query = Uri.parse(requests.get(0)).getQueryParameter("q");
        assertTrue(query, query.matches("from:alerts@hdfcbank\\.bank\\.in after:\\d+ before:\\d+"));
        long after = Long.parseLong(query.replaceAll(".*after:(\\d+).*", "$1"));
        assertEquals(LocalDate.now().minusMonths(4), java.time.Instant.ofEpochSecond(after).atZone(java.time.ZoneId.systemDefault()).toLocalDate());

        GmailReader.check(context, "token");
        assertEquals(5, CaptureStore.ops(context).length());
    }

    @Test
    public void widgetIgnoresPaymentsFromBeforeThisPeriod() throws Exception {
        JSONObject snapshot = CaptureStore.snapshot(context);
        snapshot.getJSONObject("plan").put("since", System.currentTimeMillis() - 1000);
        CaptureStore.saveSnapshot(context, snapshot);
        pay("a", "500.00", "ASHA DEMO");
        GmailReader.backfill(context, "token", () -> false);
        assertEquals("₹100", widgetValue());
    }

    @Test
    public void disconnectStopsReading() throws Exception {
        GmailReader.disconnected(context);
        pay("a", "20.00", "ASHA DEMO");
        requests.clear();
        assertEquals(0, GmailReader.check(context, "token"));
        assertTrue(requests.isEmpty());
    }

    @Test
    public void widgetCountsNewPayments() throws Exception {
        assertEquals("₹100", widgetValue());
        pay("a", "30.00", "ASHA DEMO");
        GmailReader.check(context, "token");
        // Dated earlier than today, so it comes out of every day that is left.
        assertEquals(CaptureStore.ops(context).toString(), "₹97", widgetValue());

        CaptureStore.saveSnapshot(context, CaptureStore.snapshot(context).put("locked", true));
        assertEquals("Locked", widgetValue());
        CaptureStore.saveSnapshot(context, new JSONObject());
        assertEquals("Set salary", widgetValue());
    }

    private String widgetValue() {
        View view = SafeWidget.build(context).apply(context, new FrameLayout(context));
        assertNotNull(view.findViewById(R.id.widget_add));
        return ((TextView) view.findViewById(R.id.widget_value)).getText().toString();
    }

    @Test
    public void reminderIsPostedOnItsDayOnly() throws Exception {
        JSONArray reminders = new JSONArray()
            .put(new JSONObject().put("id", "today").put("date", LocalDate.now().toString()).put("title", "Power is due tomorrow").put("text", "About ₹900"))
            .put(new JSONObject().put("id", "later").put("date", LocalDate.now().plusDays(1).toString()).put("title", "Rent").put("text", "₹1"));
        CaptureStore.saveSnapshot(context, CaptureStore.snapshot(context).put("reminders", reminders));
        new DailyReceiver().onReceive(context, new android.content.Intent(DailyReceiver.DAILY));
        assertEquals("Power is due tomorrow", title(notification("today")));
        assertNull(notification("later"));
    }

    @Test
    public void entriesStayUntilTheAppHasReadThem() throws Exception {
        pay("a", "20.00", "ASHA DEMO");
        pay("b", "30.00", "ASHA DEMO");
        GmailReader.check(context, "token");
        CaptureStore.removeUpTo(context, op(0).getLong("seq"));
        assertEquals(1, CaptureStore.ops(context).length());
        assertEquals(30, op(0).getDouble("amount"), 0);
    }
}
