package com.xxl.job.admin.business.service.impl;

import com.xxl.job.admin.business.model.XxlJobInfo;
import com.xxl.tool.response.Response;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Regression tests for stored XSS via scheduleConf / executorHandler (#4055):
 * both fields are rendered as HTML by the job list page, so add/update must
 * reject XSS payloads before they reach the database.
 */
public class XxlJobServiceImplXssTest {

    private final XxlJobServiceImpl service = new XxlJobServiceImpl();

    private XxlJobInfo baseJob() {
        XxlJobInfo jobInfo = new XxlJobInfo();
        jobInfo.setName("test-job");
        jobInfo.setAuthor("tester");
        jobInfo.setScheduleType("NONE");
        jobInfo.setExecutorHandler("demoJobHandler");
        return jobInfo;
    }

    @Test
    public void addRejectsXssInScheduleConf() {
        XxlJobInfo jobInfo = baseJob();
        jobInfo.setScheduleConf("<img src=x onerror=alert(document.domain)>");
        Response<String> response = service.add(jobInfo, null);
        assertFalse(response.isSuccess());
        assertTrue(response.getMsg().contains("scheduleConf"));
    }

    @Test
    public void addRejectsXssInExecutorHandler() {
        XxlJobInfo jobInfo = baseJob();
        jobInfo.setExecutorHandler("<svg onload=alert(1)>");
        Response<String> response = service.add(jobInfo, null);
        assertFalse(response.isSuccess());
        assertTrue(response.getMsg().contains("executorHandler"));
    }

    @Test
    public void updateRejectsXssInScheduleConf() {
        XxlJobInfo jobInfo = baseJob();
        jobInfo.setScheduleConf("<script>alert(1)</script>");
        Response<String> response = service.update(jobInfo, null);
        assertFalse(response.isSuccess());
        assertTrue(response.getMsg().contains("scheduleConf"));
    }

    @Test
    public void updateRejectsXssInExecutorHandler() {
        XxlJobInfo jobInfo = baseJob();
        jobInfo.setExecutorHandler("x\" onerror=\"alert(1)");
        Response<String> response = service.update(jobInfo, null);
        assertFalse(response.isSuccess());
        assertTrue(response.getMsg().contains("executorHandler"));
    }
}
