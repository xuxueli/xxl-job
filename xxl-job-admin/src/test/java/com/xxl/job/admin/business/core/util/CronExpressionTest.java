package com.xxl.job.admin.business.core.util;

import com.xxl.job.admin.business.scheduler.cron.CronExpression;
import com.xxl.tool.core.DateTool;
import org.junit.jupiter.api.Test;

import java.text.ParseException;
import java.time.Instant;
import java.util.Date;
import java.util.TimeZone;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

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
    public void shouldApplyStepsToNamedRanges() throws ParseException {
        assertSameSchedule("0 0 9 ? * MON-FRI/2", "0 0 9 ? * 2-6/2");
        assertSameSchedule("0 0 9 1 JAN-MAR/2 ?", "0 0 9 1 1-3/2 ?");
        assertSameSchedule("0 0 9 1 NOV-FEB/2 ?", "0 0 9 1 11-2/2 ?");
        assertSameSchedule("0 0 9 ? * MON-FRI", "0 0 9 ? * 2-6");
    }

    @Test
    public void shouldRejectInvalidStepsInNamedRanges() {
        assertFalse(CronExpression.isValidExpression("0 0 9 ? * MON-FRI/"));
        assertFalse(CronExpression.isValidExpression("0 0 9 ? * MON-FRI/0"));
        assertFalse(CronExpression.isValidExpression("0 0 9 ? * MON-FRI/-1"));
        assertFalse(CronExpression.isValidExpression("0 0 9 ? * MON-FRI/8"));
        assertFalse(CronExpression.isValidExpression("0 0 9 1 JAN-MAR/13 ?"));
    }

    private static void assertSameSchedule(String namedRange, String numericRange) throws ParseException {
        CronExpression named = new CronExpression(namedRange);
        CronExpression numeric = new CronExpression(numericRange);
        TimeZone utc = TimeZone.getTimeZone("UTC");
        named.setTimeZone(utc);
        numeric.setTimeZone(utc);

        Date reference = Date.from(Instant.parse("2026-11-30T09:00:00Z"));
        Date first = numeric.getNextValidTimeAfter(reference);
        assertEquals(first, named.getNextValidTimeAfter(reference), namedRange);
        assertEquals(numeric.getNextValidTimeAfter(first), named.getNextValidTimeAfter(first), namedRange);
    }
}
