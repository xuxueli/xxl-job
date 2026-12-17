package com.xxl.job.admin.business.scheduler.alarm.impl;

import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

public class EmailJobAlarmTest {

    @Test
    public void escapeHtmlEscapesMarkupInDynamicValues() {
        String escaped = EmailJobAlarm.escapeHtml("<a href=\"https://example.com\">click</a> & 'x'");
        assertEquals("&lt;a href=&quot;https://example.com&quot;&gt;click&lt;/a&gt; &amp; &#39;x&#39;", escaped);
        assertFalse(escaped.contains("<a "));
    }

    @Test
    public void escapeHtmlHandlesNullAndPlainText() {
        assertEquals("", EmailJobAlarm.escapeHtml(null));
        assertEquals("plain job name", EmailJobAlarm.escapeHtml("plain job name"));
    }

    @Test
    public void parseAlarmEmailsTrimsDedupesAndSkipsInvalidRecipients() {
        Set<String> emails = EmailJobAlarm.parseAlarmEmails(
                " ops@example.com, not-an-email, ,ops@example.com, dev@example.com ");
        assertEquals(2, emails.size());
        assertTrue(emails.contains("ops@example.com"));
        assertTrue(emails.contains("dev@example.com"));
    }

    @Test
    public void parseAlarmEmailsHandlesNullAndBlank() {
        assertTrue(EmailJobAlarm.parseAlarmEmails(null).isEmpty());
        assertTrue(EmailJobAlarm.parseAlarmEmails("  , ,").isEmpty());
    }
}
