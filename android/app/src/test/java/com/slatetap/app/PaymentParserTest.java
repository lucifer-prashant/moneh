package com.slatetap.app;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

/** Every name, account and reference number here is made up. */
public class PaymentParserTest {

    private static final String UPI =
        "❗ You have done a UPI txn. Check details! \nDear Customer, Greetings from HDFC Bank! " +
        "Rs.20.00 is debited from your account ending 0000 towards VPA ******demo@okbank (Mrs ASHA DEMO) on 05-01-26. " +
        "UPI transaction reference no.: 100000000001. If you did not authorize this transaction, please report it.";

    @Test
    public void readsUpiPayment() {
        PaymentParser.Result r = PaymentParser.parse(UPI);
        assertEquals(PaymentParser.Kind.PAYMENT, r.kind);
        assertEquals(20, r.amount, 0);
        assertEquals("Mrs ASHA DEMO", r.payee);
        assertEquals("demo@okbank", r.vpa);
        assertEquals("100000000001", r.reference);
        assertArrayEquals(new int[] { 2026, 1, 5 }, r.date);
        assertFalse(r.card);
    }

    @Test
    public void readsNameWithoutBracketsAndLargeAmounts() {
        PaymentParser.Result r = PaymentParser.parse(
            "Rs.1,23,456.78 has been debited from account 0000 to VPA shop@okbank DEMO STORES on 5 Jan 2026."
        );
        assertEquals(123456.78, r.amount, 0);
        assertEquals("DEMO STORES", r.payee);
        assertEquals("shop@okbank", r.vpa);
        assertArrayEquals(new int[] { 2026, 1, 5 }, r.date);
    }

    @Test
    public void readsNameStuckToTheUpiId() {
        PaymentParser.Result r = PaymentParser.parse("Rs.5 is debited from your account ending 0000 towards VPA **demo@okbank(ASHA DEMO) on 05-01-26.");
        assertEquals("demo@okbank", r.vpa);
        assertEquals("ASHA DEMO", r.payee);
    }

    @Test
    public void securityFootersDoNotHideAPayment() {
        String footer = " Never share your OTP or one-time password. Refunds are credited in 5 days.";
        assertEquals(20, PaymentParser.parse(UPI + footer).amount, 0);
    }

    @Test
    public void readsCardPayment() {
        PaymentParser.Result r = PaymentParser.parse(
            "Thank you for using your HDFC Bank Debit Card ending 0000 for Rs 349.00 at DEMO CAFE on 05-01-2026 10:00:00."
        );
        assertTrue(r.card);
        assertEquals(349, r.amount, 0);
        assertEquals("DEMO CAFE", r.payee);
    }

    @Test
    public void readsAutopayRegistration() {
        PaymentParser.Result r = PaymentParser.parse(
            "Your payment for DEMO MUSIC is registered for E-mandate (Auto payment) on your HDFC Bank Debit Card ending 0000. " +
            "Current transaction amount: INR 119.00 Maximum amount: INR 5,000.00 Frequency: monthly Start date: 07/01/2026"
        );
        assertEquals(PaymentParser.Kind.AUTOPAY, r.kind);
        assertEquals("DEMO MUSIC", r.payee);
        assertEquals(119, r.amount, 0);
        assertTrue(r.monthly);
        assertArrayEquals(new int[] { 2026, 1, 7 }, r.date);
    }

    @Test
    public void ignoresMoneyThatHasNotLeft() {
        for (String text : new String[] {
            "Rs.500 is credited to your account ending 0000 by VPA demo@okbank",
            "Rs.500 will be debited from your account ending 0000 on 05-01-26",
            "Your OTP is 000000 for a transaction of Rs.500 at DEMO on your Debit Card",
            "Your transaction of Rs.500 at DEMO on your Credit Card was declined",
        }) {
            assertNull(text, PaymentParser.parse(text));
            assertFalse(text, PaymentParser.looksUnfamiliar(text));
        }
        assertNull(PaymentParser.parse("Your statement is ready"));
        assertFalse(PaymentParser.looksUnfamiliar("Your statement is ready"));
    }

    @Test
    public void flagsWordingItDoesNotKnow() {
        String unknown = "We have processed an outward remittance of Rs. 900 from your account.";
        assertNull(PaymentParser.parse(unknown));
        assertTrue(PaymentParser.looksUnfamiliar(unknown));
        // Taken from the account, but maybe given back: worth a look.
        String unclear = "Rs.500 is debited from your account ending 0000. The transaction failed.";
        assertNull(PaymentParser.parse(unclear));
        assertTrue(PaymentParser.looksUnfamiliar(unclear));
    }

    @Test
    public void sameFriendWithOrWithoutTitleIsOnePayee() {
        assertEquals("asha demo|demo@okbank", PaymentParser.payeeKey("Mrs ASHA DEMO", "demo@okbank"));
        assertEquals("asha demo|demo@okbank", PaymentParser.payeeKey("Asha  Demo.", "demo@okbank"));
        assertEquals("", PaymentParser.payeeKey("", ""));
    }
}
