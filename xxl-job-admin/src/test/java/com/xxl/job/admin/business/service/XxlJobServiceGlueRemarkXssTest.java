package com.xxl.job.admin.business.service;

import com.xxl.job.admin.business.model.XxlJobInfo;
import com.xxl.job.admin.business.service.impl.XxlJobServiceImpl;
import com.xxl.tool.response.Response;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;

/**
 * Regression test for issue #4059: glueRemark written through
 * /jobinfo/insert (and /jobinfo/update) must be rejected when it carries
 * an XSS payload, matching the check already applied by /jobcode/save.
 * The validation runs before any mapper access, so no database is needed.
 */
public class XxlJobServiceGlueRemarkXssTest {

    private XxlJobInfo jobWithGlueRemark(String glueRemark) {
        XxlJobInfo jobInfo = new XxlJobInfo();
        jobInfo.setName("test-job");
        jobInfo.setAuthor("tester");
        jobInfo.setGlueRemark(glueRemark);
        jobInfo.setScheduleType("NONE");
        jobInfo.setExecutorRouteStrategy("FIRST");
        jobInfo.setMisfireStrategy("DO_NOTHING");
        jobInfo.setExecutorBlockStrategy("SERIAL_EXECUTION");
        return jobInfo;
    }

    @Test
    public void addRejectsXssGlueRemark() {
        XxlJobServiceImpl service = new XxlJobServiceImpl();
        Response<String> response = service.add(
                jobWithGlueRemark("<img src=x onerror=alert(1)>"), null);
        assertFalse(response.isSuccess());
    }

    @Test
    public void updateRejectsXssGlueRemark() {
        XxlJobServiceImpl service = new XxlJobServiceImpl();
        Response<String> response = service.update(
                jobWithGlueRemark("<script>alert(1)</script>"), null);
        assertFalse(response.isSuccess());
    }
}
