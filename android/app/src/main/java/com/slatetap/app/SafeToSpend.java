package com.slatetap.app;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

/** The same sum as safeToday() in src/utils/plan.ts, so the widget can move on without opening the app. */
final class SafeToSpend {

    private SafeToSpend() {}

    /**
     * @param left what was left until payday when the app last worked it out, on day {@code asOf}
     * @param spentOnAsOf how much of that day's spending is already taken out of {@code left}
     * @param earlier captured since then, before today
     * @param todays captured since then, today
     */
    static double today(
        double left,
        double spentOnAsOf,
        LocalDate asOf,
        LocalDate payday,
        LocalDate today,
        double earlier,
        double todays
    ) {
        double spentToday = todays + (asOf.equals(today) ? spentOnAsOf : 0);
        double leftThisMorning = left + (asOf.equals(today) ? spentOnAsOf : 0) - earlier;
        long days = Math.max(1, ChronoUnit.DAYS.between(today, payday));
        return leftThisMorning / days - spentToday;
    }
}
