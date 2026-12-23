package com.slatetap.app;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Reads HDFC Bank's alert emails. The text may be cut off, because it comes from a notification. */
final class PaymentParser {

    enum Kind {
        PAYMENT,
        AUTOPAY
    }

    static final class Result {

        Kind kind;
        /** Null when the text was cut off before the amount. */
        Double amount;
        String payee = "";
        /** The part of the UPI ID that HDFC does not hide, or empty. */
        String vpa = "";
        boolean card;
        /** The bank's reference number, or empty. */
        String reference = "";
        /** Year, month (1 to 12) and day, or null. */
        int[] date;
        boolean monthly;
    }

    private static final int FLAGS = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
    private static final String MONEY = "(?:Rs\\.?|INR|₹)\\s*([\\d,]+(?:\\.\\d{1,2})?)(?![\\d,])";
    private static final String DATE = "(\\d{1,2}[-/ ](?:\\d{1,2}|[a-z]{3,9})[-/, ]+\\d{4}|\\d{1,2}[-/ ](?:\\d{1,2}|[a-z]{3,9})[-/, ]+\\d{2})(?!\\d)";

    private static final Pattern NOT_A_PAYMENT = Pattern.compile(
        "will be (?:debited|charged|deducted)|declined|unsuccessful|\\bfailed\\b|credited|refund|revers(?:ed|al)|OTP (?:is|for)\\b|minimum amount due",
        FLAGS
    );
    /** Wording that means a debit did not go through. Footers mention refunds and OTPs, so those do not count. */
    private static final Pattern DEBIT_FAILED = Pattern.compile("declined|unsuccessful|\\bfailed\\b|revers(?:ed|al)", FLAGS);
    private static final Pattern AUTOPAY = Pattern.compile("payment for (.+?) is registered for E-?mandate", FLAGS);
    private static final Pattern AUTOPAY_AMOUNT = Pattern.compile("current transaction amount:?\\s*" + MONEY, FLAGS);
    private static final Pattern AUTOPAY_START = Pattern.compile("start date:?\\s*" + DATE, FLAGS);
    private static final Pattern DEBITED = Pattern.compile(
        MONEY + "\\s+(?:is|was|has been)\\s+(?:successfully\\s+)?debited",
        FLAGS
    );
    private static final Pattern CARD = Pattern.compile("(?:debit|credit)\\s+card", FLAGS);
    private static final Pattern CARD_AMOUNT = Pattern.compile("(?:for|of)\\s+" + MONEY, FLAGS);
    private static final Pattern CARD_USED = Pattern.compile("using your|\\bused\\b|\\bspent\\b|\\bcharged\\b|transaction of", FLAGS);
    private static final Pattern MERCHANT = Pattern.compile("\\bat\\s+(\\S.{0,60}?)\\s+on\\s+" + DATE, FLAGS);
    private static final Pattern TOWARDS = Pattern.compile("(?:towards|\\bto)\\s+(?:VPA\\s+)?([^\\s(]+@[^\\s(]+)(?=[\\s(])", FLAGS);
    private static final Pattern NAME_IN_BRACKETS = Pattern.compile("^\\s*\\(([^)]*)\\)");
    private static final Pattern NAME_BEFORE_DATE = Pattern.compile("^\\s+(\\S.{0,60}?)\\s+on\\s+" + DATE, FLAGS);
    private static final Pattern ON_DATE = Pattern.compile("\\bon\\s+" + DATE, FLAGS);
    private static final Pattern REFERENCE = Pattern.compile("reference\\s+(?:no\\.?|number)\\s*(?:is)?\\s*:?\\s*(\\d{8,})(?!\\d|…)", FLAGS);
    private static final Pattern PAID_SUBJECT = Pattern.compile("you have done a UPI txn", FLAGS);

    /** At least this much of a UPI ID must be showing before it can identify anyone. */
    private static final int MIN_VPA = 4;

    private static final Pattern COMPANY = Pattern.compile(
        "(?: (?:private|pvt|p))?(?: (?:limited|ltd|llp|limite|limit|limi|lim))$| (?:private|privat|pvt)$"
    );
    private static final Pattern COMPANY_WORD = Pattern.compile(" (?:media|marketplace|technologies|technology|internet|india)$");
    private static final Pattern OUTLET = Pattern.compile("^(\\S+ .*\\S) [a-z]+\\d+$");

    private PaymentParser() {}

    /** True for wording this class does not know, in an email that mentions an amount. */
    static boolean looksUnfamiliar(String text) {
        String flat = flat(text);
        if (DEBITED.matcher(flat).find()) return true;
        return !NOT_A_PAYMENT.matcher(flat).find() && Pattern.compile(MONEY, FLAGS).matcher(flat).find();
    }

    /** Returns null when the email is not about money that has left the account. */
    static Result parse(String raw) {
        String text = flat(raw);

        Matcher autopay = AUTOPAY.matcher(text);
        if (autopay.find()) {
            Matcher amount = AUTOPAY_AMOUNT.matcher(text);
            if (!amount.find()) return null;
            Result r = new Result();
            r.kind = Kind.AUTOPAY;
            r.card = true;
            r.payee = autopay.group(1).trim();
            r.amount = money(amount.group(1));
            Matcher start = AUTOPAY_START.matcher(text);
            if (start.find()) r.date = date(start.group(1));
            r.monthly = Pattern.compile("frequency:?\\s*monthly", FLAGS).matcher(text).find();
            return r;
        }

        Matcher debited = DEBITED.matcher(text);
        boolean isDebit = debited.find();
        if ((isDebit ? DEBIT_FAILED : NOT_A_PAYMENT).matcher(text).find()) return null;

        Result r = new Result();
        r.kind = Kind.PAYMENT;
        Matcher reference = REFERENCE.matcher(text);
        if (reference.find()) r.reference = reference.group(1);

        r.card = CARD.matcher(text).find();

        if (isDebit) {
            r.amount = money(debited.group(1));
        } else if (r.card && CARD_USED.matcher(text).find()) {
            Matcher amount = CARD_AMOUNT.matcher(text);
            if (!amount.find()) return null;
            r.amount = money(amount.group(1));
        } else if (PAID_SUBJECT.matcher(text).find()) {
            return r;
        } else {
            return null;
        }

        Matcher towards = TOWARDS.matcher(text);
        if (towards.find()) {
            r.card = false;
            r.vpa = towards.group(1).replaceAll("^[*xX•]{2,}", "").toLowerCase(Locale.ROOT);
            String rest = text.substring(towards.end());
            Matcher name = NAME_IN_BRACKETS.matcher(rest);
            if (!name.find()) name = NAME_BEFORE_DATE.matcher(rest);
            if (name.reset().find()) r.payee = name.group(1).trim();
        } else {
            Matcher merchant = MERCHANT.matcher(text);
            if (merchant.find()) r.payee = merchant.group(1).trim();
        }
        Matcher on = ON_DATE.matcher(text);
        if (on.find()) r.date = date(on.group(1));
        return r;
    }

    private static String flat(String raw) {
        return raw.replaceAll("[\\s\\u00A0\\u200B-\\u200D\\uFEFF]+", " ").trim();
    }

    /** What a payee is remembered by. Empty when nothing about the payee was readable. */
    static String payeeKey(String payee, String vpa) {
        String name = payee
            .toLowerCase(Locale.ROOT)
            .replaceAll("[^\\p{L}\\p{N}]+", " ")
            .trim()
            .replaceAll("^(?:mr|mrs|ms|miss|dr|shri|smt|m s) (?=\\S)", "");
        return name.isEmpty() && vpa.isEmpty() ? "" : name + "|" + vpa;
    }

    /** "zomato media private limited" and "zomato ltd" are both "zomato". The same rules as payees.ts. */
    static String shopName(String name) {
        String shop = COMPANY.matcher(name).replaceFirst("");
        if (!shop.equals(name)) shop = COMPANY_WORD.matcher(shop).replaceFirst("");
        return OUTLET.matcher(shop).replaceFirst("$1");
    }

    /** The same rule as samePayee in payees.ts. The bank does not write a payee the same way every time. */
    static boolean samePayee(String a, String b) {
        if (a.isEmpty() || b.isEmpty()) return false;
        if (a.equals(b)) return true;
        String[] first = a.split("\\|", 2);
        String[] second = b.split("\\|", 2);
        if (!first[0].isEmpty() && shopName(first[0]).equals(shopName(second[0]))) return true;
        String idA = first.length > 1 ? first[1] : "";
        String idB = second.length > 1 ? second[1] : "";
        return (
            Math.min(idA.split("@", 2)[0].length(), idB.split("@", 2)[0].length()) >= MIN_VPA &&
            (idA.endsWith(idB) || idB.endsWith(idA)) &&
            (first[0].startsWith(second[0]) || second[0].startsWith(first[0]))
        );
    }

    private static double money(String digits) {
        return Double.parseDouble(digits.replace(",", ""));
    }

    private static int[] date(String value) {
        String[] parts = value.trim().split("[-/, ]+");
        if (parts.length != 3) return null;
        try {
            int day = Integer.parseInt(parts[0]);
            int year = Integer.parseInt(parts[2]);
            int month;
            if (Character.isDigit(parts[1].charAt(0))) {
                month = Integer.parseInt(parts[1]);
            } else {
                month = "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(parts[1].substring(0, 3).toLowerCase(Locale.ROOT)) / 3 + 1;
            }
            if (year < 100) year += 2000;
            return month < 1 || month > 12 || day < 1 || day > 31 ? null : new int[] { year, month, day };
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
