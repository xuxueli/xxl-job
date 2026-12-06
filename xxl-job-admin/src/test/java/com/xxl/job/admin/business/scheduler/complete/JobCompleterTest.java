package com.xxl.job.admin.business.scheduler.complete;

import com.xxl.job.admin.business.mapper.XxlJobInfoMapper;
import com.xxl.job.admin.business.mapper.XxlJobLogMapper;
import com.xxl.job.admin.business.model.XxlJobInfo;
import com.xxl.job.admin.business.model.XxlJobLog;
import com.xxl.job.admin.business.scheduler.config.XxlJobAdminBootstrap;
import com.xxl.job.admin.business.scheduler.thread.JobTriggerPoolHelper;
import com.xxl.job.admin.business.scheduler.trigger.TriggerTypeEnum;
import com.xxl.job.admin.framework.util.I18nUtil;
import com.xxl.job.core.context.XxlJobContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InOrder;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.MockedStatic;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * JobCompleter test: a job log can only be completed once, and child jobs are triggered only by the caller
 * that completed it (no database needed).
 */
@ExtendWith(MockitoExtension.class)
public class JobCompleterTest {

    private static final long LOG_ID = 100L;
    private static final int JOB_ID = 1;

    @Mock
    private XxlJobInfoMapper xxlJobInfoMapper;
    @Mock
    private XxlJobLogMapper xxlJobLogMapper;
    @InjectMocks
    private JobCompleter jobCompleter;

    private JobTriggerPoolHelper jobTriggerPoolHelper;
    private MockedStatic<XxlJobAdminBootstrap> bootstrapStatic;
    private MockedStatic<I18nUtil> i18nStatic;

    /**
     * the handle_code column of the log row, the conditional update only succeeds while it is 0
     */
    private final AtomicInteger rowHandleCode = new AtomicInteger(0);

    @BeforeEach
    public void setUp() {
        jobTriggerPoolHelper = mock(JobTriggerPoolHelper.class);
        XxlJobAdminBootstrap bootstrap = mock(XxlJobAdminBootstrap.class);
        lenient().when(bootstrap.getJobTriggerPoolHelper()).thenReturn(jobTriggerPoolHelper);

        bootstrapStatic = org.mockito.Mockito.mockStatic(XxlJobAdminBootstrap.class);
        bootstrapStatic.when(XxlJobAdminBootstrap::getInstance).thenReturn(bootstrap);
        i18nStatic = org.mockito.Mockito.mockStatic(I18nUtil.class);
        i18nStatic.when(() -> I18nUtil.getString(anyString())).thenAnswer(invocation -> invocation.getArgument(0));

        // like "UPDATE ... WHERE id = ? AND handle_code = 0": only the first caller updates a row
        when(xxlJobLogMapper.updateHandleInfo(any())).thenAnswer(invocation -> {
            XxlJobLog log = invocation.getArgument(0);
            return rowHandleCode.compareAndSet(0, log.getHandleCode()) ? 1 : 0;
        });
    }

    @AfterEach
    public void tearDown() {
        bootstrapStatic.close();
        i18nStatic.close();
    }

    private void givenJobWithChildren(String childJobId) {
        XxlJobInfo jobInfo = new XxlJobInfo();
        jobInfo.setId(JOB_ID);
        jobInfo.setChildJobId(childJobId);
        lenient().when(xxlJobInfoMapper.loadById(JOB_ID)).thenReturn(jobInfo);
    }

    private XxlJobLog callbackLog(int handleCode) {
        XxlJobLog log = new XxlJobLog();
        log.setId(LOG_ID);
        log.setJobId(JOB_ID);
        log.setHandleCode(handleCode);
        log.setHandleMsg("result");
        return log;
    }

    private void verifyChildTriggered(int times, int childJobId) {
        verify(jobTriggerPoolHelper, times(times))
                .trigger(eq(childJobId), eq(TriggerTypeEnum.PARENT), eq(-1), eq(null), eq(null), eq(null));
    }

    @Test
    public void repeatedCompleteTriggersChildJobsOnlyOnce() {
        givenJobWithChildren("2,3");

        // the same callback is handled twice (executor retry, or two callback threads)
        int first = jobCompleter.complete(callbackLog(XxlJobContext.HANDLE_CODE_SUCCESS));
        int second = jobCompleter.complete(callbackLog(XxlJobContext.HANDLE_CODE_SUCCESS));

        assertEquals(1, first);
        assertEquals(0, second);
        verifyChildTriggered(1, 2);
        verifyChildTriggered(1, 3);
    }

    @Test
    public void childJobsAreTriggeredAfterTheLogIsCompleted() {
        givenJobWithChildren("2");

        jobCompleter.complete(callbackLog(XxlJobContext.HANDLE_CODE_SUCCESS));

        InOrder inOrder = inOrder(xxlJobLogMapper, jobTriggerPoolHelper);
        inOrder.verify(xxlJobLogMapper).updateHandleInfo(any());
        inOrder.verify(jobTriggerPoolHelper).trigger(eq(2), eq(TriggerTypeEnum.PARENT), eq(-1), eq(null), eq(null), eq(null));
    }

    @Test
    public void childJobsAreNotTriggeredWhenTheLogWasAlreadyCompleted() {
        givenJobWithChildren("2");
        rowHandleCode.set(XxlJobContext.HANDLE_CODE_FAIL);     // already completed, e.g. marked lost or killed

        int ret = jobCompleter.complete(callbackLog(XxlJobContext.HANDLE_CODE_SUCCESS));

        assertEquals(0, ret);
        verify(jobTriggerPoolHelper, never()).trigger(any(Integer.class), any(), any(Integer.class), any(), any(), any());
        assertEquals(XxlJobContext.HANDLE_CODE_FAIL, rowHandleCode.get());
    }

    @Test
    public void childJobsAreNotTriggeredWhenTheJobFailed() {
        givenJobWithChildren("2");

        int ret = jobCompleter.complete(callbackLog(XxlJobContext.HANDLE_CODE_FAIL));

        assertEquals(1, ret);
        verify(jobTriggerPoolHelper, never()).trigger(any(Integer.class), any(), any(Integer.class), any(), any(), any());
    }

    @Test
    public void childJobMessageIsStoredWithTheLog() {
        givenJobWithChildren("2");
        XxlJobLog log = callbackLog(XxlJobContext.HANDLE_CODE_SUCCESS);

        jobCompleter.complete(log);

        // handle msg = original msg + trigger-child msg, saved by the same single update
        assertEquals(true, log.getHandleMsg().startsWith("result<br><br>"));
        assertEquals(true, log.getHandleMsg().contains("jobconf_trigger_child_run"));
        verify(xxlJobLogMapper, times(1)).updateHandleInfo(log);
    }

    @Test
    public void nullHandleMsgDoesNotFailComplete() {
        givenJobWithChildren("2");
        XxlJobLog log = callbackLog(XxlJobContext.HANDLE_CODE_SUCCESS);
        log.setHandleMsg(null);

        int ret = jobCompleter.complete(log);

        assertEquals(1, ret);
        assertEquals(true, log.getHandleMsg().contains("jobconf_trigger_child_run"));
        verifyChildTriggered(1, 2);
    }
}
