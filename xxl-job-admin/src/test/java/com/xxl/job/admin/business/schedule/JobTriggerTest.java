package com.xxl.job.admin.business.schedule;

import com.xxl.job.admin.business.mapper.XxlJobGroupMapper;
import com.xxl.job.admin.business.mapper.XxlJobInfoMapper;
import com.xxl.job.admin.business.mapper.XxlJobLogMapper;
import com.xxl.job.admin.business.model.XxlJobGroup;
import com.xxl.job.admin.business.model.XxlJobInfo;
import com.xxl.job.admin.business.model.XxlJobLog;
import com.xxl.job.admin.business.scheduler.config.XxlJobAdminBootstrap;
import com.xxl.job.admin.business.scheduler.route.ExecutorRouteStrategyEnum;
import com.xxl.job.admin.business.scheduler.trigger.JobTrigger;
import com.xxl.job.admin.business.scheduler.trigger.TriggerTypeEnum;
import com.xxl.job.core.context.XxlJobContext;
import com.xxl.job.core.openapi.executor.ExecutorBiz;
import com.xxl.tool.response.Response;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.MockedStatic;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.Date;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.same;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
public class JobTriggerTest {

    @Mock private XxlJobInfoMapper jobInfoMapper;
    @Mock private XxlJobGroupMapper jobGroupMapper;
    @Mock private XxlJobLogMapper jobLogMapper;
    @InjectMocks private JobTrigger trigger;

    @Test
    public void clearingAddressesDropsPreviouslyReadExecutors() {
        XxlJobGroup group = new XxlJobGroup();
        for (String empty : new String[]{null, "", "  "}) {
            group.setAddressList("a,b");
            assertEquals(List.of("a", "b"), group.getRegistryList());
            group.setAddressList(empty);
            assertNull(group.getRegistryList());
        }
    }

    private XxlJobGroup broadcastGroup() {
        XxlJobInfo job = new XxlJobInfo();
        job.setId(1);
        job.setJobGroup(2);
        job.setGlueUpdatetime(new Date());
        job.setExecutorRouteStrategy(ExecutorRouteStrategyEnum.SHARDING_BROADCAST.name());
        when(jobInfoMapper.loadById(1)).thenReturn(job);
        XxlJobGroup group = spy(new XxlJobGroup());
        group.setAddressList("old");
        when(jobGroupMapper.load(2)).thenReturn(group);
        return group;
    }

    @Test
    public void broadcastUsesOneRegistrySnapshotAfterOverride() {
        XxlJobGroup group = broadcastGroup();
        ExecutorBiz executor = mock(ExecutorBiz.class);
        when(executor.trigger(any())).thenAnswer(call -> Response.ofSuccess());
        try (MockedStatic<XxlJobAdminBootstrap> admin = mockStatic(XxlJobAdminBootstrap.class)) {
            admin.when(() -> XxlJobAdminBootstrap.getExecutorBiz(anyString(), same(group))).thenReturn(executor);
            trigger.trigger(1, TriggerTypeEnum.MANUAL, -1, null, null, " b, a , c ");
        }

        ArgumentCaptor<XxlJobLog> logs = ArgumentCaptor.forClass(XxlJobLog.class);
        verify(jobLogMapper, times(3)).updateTriggerInfo(logs.capture());
        List<String> addresses = List.of("b", "a", "c");
        for (int i = 0; i < addresses.size(); i++) {
            XxlJobLog log = logs.getAllValues().get(i);
            assertEquals(XxlJobContext.HANDLE_CODE_SUCCESS, log.getTriggerCode());
            assertEquals(addresses.get(i), log.getExecutorAddress());
            assertEquals(i + "/3", log.getExecutorShardingParam());
            assertTrue(log.getTriggerMsg().contains("[b, a, c]"));
        }
        verify(group).getRegistryList();
    }

    @Test
    public void retryKeepsShardNumbersAfterAnExecutorLeaves() {
        XxlJobGroup group = broadcastGroup();
        group.setAddressList("a,b");
        ExecutorBiz executor = mock(ExecutorBiz.class);
        when(executor.trigger(any())).thenReturn(Response.ofSuccess());
        try (MockedStatic<XxlJobAdminBootstrap> admin = mockStatic(XxlJobAdminBootstrap.class)) {
            admin.when(() -> XxlJobAdminBootstrap.getExecutorBiz("a", group)).thenReturn(executor);
            trigger.trigger(1, TriggerTypeEnum.RETRY, -1, "2/3", null, null);
        }
        ArgumentCaptor<XxlJobLog> log = ArgumentCaptor.forClass(XxlJobLog.class);
        verify(jobLogMapper).updateTriggerInfo(log.capture());
        assertEquals(XxlJobContext.HANDLE_CODE_SUCCESS, log.getValue().getTriggerCode());
        assertEquals("a", log.getValue().getExecutorAddress());
        assertEquals("2/3", log.getValue().getExecutorShardingParam());
    }
}
