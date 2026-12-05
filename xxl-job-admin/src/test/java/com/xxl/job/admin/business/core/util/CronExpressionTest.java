package com.xxl.job.admin.business.core.util;

import com.xxl.job.admin.business.scheduler.cron.CronExpression;
import com.xxl.tool.core.DateTool;
import org.junit.jupiter.api.Test;

import java.text.ParseException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.TimeZone;

import static org.junit.jupiter.api.Assertions.assertEquals;

public class CronExpressionTest {

    @Test
    public void shouldWriteValueAsString() throws ParseException {
        CronExpression cronExpression = new CronExpression("0 0 0 ? * 1");
        Date lastTriggerTime = new Date();
        for (int i = 0; i < 5; i++) {
            Date nextTriggerTime = cronExpression.getNextValidTimeAfter(lastTriggerTime);
            System.out.println(DateTool.formatDateTime(nextTriggerTime));

            lastTriggerTime = nextTriggerTime;
        }
    }

    @Test
    public void shouldKeepFiringThroughRepeatedHourWhenClocksGoBack() throws ParseException {
        // US/Eastern fell back on 2025-11-02 at 02:00 EDT (06:00Z) to 01:00 EST: 01:00-02:00 local time happened twice
        List<Instant> fireTimes = fireTimes("0 0/5 * * * ?", "America/New_York",
                "2025-11-02T04:30:00Z", "2025-11-02T07:30:00Z");

        // every 5 minutes of real time, through both 01:xx hours
        assertEquals(36, fireTimes.size());
        for (int i = 0; i < fireTimes.size(); i++) {
            assertEquals(Instant.parse("2025-11-02T04:35:00Z").plusSeconds(300L * i), fireTimes.get(i));
        }
    }

    @Test
    public void shouldFireInBothOccurrencesOfRepeatedWallClockTime() throws ParseException {
        List<Instant> fireTimes = fireTimes("0 30 * * * ?", "America/New_York",
                "2025-11-02T03:00:00Z", "2025-11-02T08:00:00Z");

        // 23:30 EDT, 00:30 EDT, 01:30 EDT, 01:30 EST, 02:30 EST
        assertEquals(List.of(
                Instant.parse("2025-11-02T03:30:00Z"),
                Instant.parse("2025-11-02T04:30:00Z"),
                Instant.parse("2025-11-02T05:30:00Z"),
                Instant.parse("2025-11-02T06:30:00Z"),
                Instant.parse("2025-11-02T07:30:00Z")), fireTimes);
    }

    @Test
    public void shouldRunFixedTimeJobOnceWhenClocksGoBack() throws ParseException {
        List<Instant> fireTimes = fireTimes("0 30 1 * * ?", "America/New_York",
                "2025-11-01T12:00:00Z", "2025-11-03T12:00:00Z");

        // once on the day the clocks go back
        assertEquals(List.of(
                Instant.parse("2025-11-02T06:30:00Z"),
                Instant.parse("2025-11-03T06:30:00Z")), fireTimes);
    }

    @Test
    public void shouldHandleHalfHourFallBack() throws ParseException {
        // Australia/Lord_Howe went from +11:00 to +10:30 on 2025-04-06 at 02:00 local time (15:00Z)
        List<Instant> fireTimes = fireTimes("0 0/5 * * * ?", "Australia/Lord_Howe",
                "2025-04-05T14:00:00Z", "2025-04-05T16:00:00Z");

        assertEquals(24, fireTimes.size());
        for (int i = 0; i < fireTimes.size(); i++) {
            assertEquals(Instant.parse("2025-04-05T14:05:00Z").plusSeconds(300L * i), fireTimes.get(i));
        }
    }

    @Test
    public void shouldSkipMissingHourWhenClocksGoForward() throws ParseException {
        // US/Eastern sprang forward on 2025-03-09 at 02:00 EST (07:00Z) to 03:00 EDT: no gap in real time
        List<Instant> fireTimes = fireTimes("0 0/5 * * * ?", "America/New_York",
                "2025-03-09T06:30:00Z", "2025-03-09T07:30:00Z");

        assertEquals(12, fireTimes.size());
        for (int i = 0; i < fireTimes.size(); i++) {
            assertEquals(Instant.parse("2025-03-09T06:35:00Z").plusSeconds(300L * i), fireTimes.get(i));
        }
    }

    private static List<Instant> fireTimes(String cron, String timeZone, String from, String to) throws ParseException {
        CronExpression cronExpression = new CronExpression(cron);
        cronExpression.setTimeZone(TimeZone.getTimeZone(timeZone));
        Instant end = Instant.parse(to);
        List<Instant> fireTimes = new ArrayList<>();
        Date next = cronExpression.getNextValidTimeAfter(Date.from(Instant.parse(from)));
        while (next != null && !next.toInstant().isAfter(end)) {
            fireTimes.add(next.toInstant());
            next = cronExpression.getNextValidTimeAfter(next);
        }
        return fireTimes;
    }
}
