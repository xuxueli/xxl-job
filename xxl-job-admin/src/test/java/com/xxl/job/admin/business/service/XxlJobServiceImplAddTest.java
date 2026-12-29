package com.xxl.job.admin.business.service;

import com.xxl.job.admin.business.constant.TriggerStatus;
import com.xxl.job.admin.business.controller.JobInfoController;
import com.xxl.job.admin.business.mapper.XxlJobGroupMapper;
import com.xxl.job.admin.business.mapper.XxlJobInfoMapper;
import com.xxl.job.admin.business.model.XxlJobGroup;
import com.xxl.job.admin.business.model.XxlJobInfo;
import com.xxl.job.admin.business.service.impl.XxlJobServiceImpl;
import com.xxl.sso.core.model.LoginInfo;
import com.xxl.tool.response.Response;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Regression tests for #4065: /jobinfo/insert bound scheduling-state fields
 * straight from the request, so triggerStatus=1 with an expired
 * triggerNextTime created a job the scheduler fired immediately (CSRF to
 * GLUE RCE), and the state-changing endpoints accepted GET.
 */
public class XxlJobServiceImplAddTest {

    @SuppressWarnings("unchecked")
    private static <T> T proxy(Class<T> type, java.lang.reflect.InvocationHandler handler) {
        return (T) Proxy.newProxyInstance(type.getClassLoader(), new Class<?>[]{type}, handler);
    }

    private static void inject(Object target, String field, Object value) throws Exception {
        Field f = target.getClass().getDeclaredField(field);
        f.setAccessible(true);
        f.set(target, value);
    }

    @Test
    public void addIgnoresClientSuppliedSchedulingState() throws Exception {
        AtomicReference<XxlJobInfo> saved = new AtomicReference<>();
        XxlJobServiceImpl service = new XxlJobServiceImpl();
        inject(service, "xxlJobGroupMapper", proxy(XxlJobGroupMapper.class, (p, m, a) -> {
            if ("load".equals(m.getName())) {
                XxlJobGroup group = new XxlJobGroup();
                group.setId(1);
                return group;
            }
            throw new UnsupportedOperationException(m.getName());
        }));
        inject(service, "xxlJobInfoMapper", proxy(XxlJobInfoMapper.class, (p, m, a) -> {
            if ("save".equals(m.getName())) {
                XxlJobInfo info = (XxlJobInfo) a[0];
                info.setId(27);
                saved.set(info);
                return 1;
            }
            throw new UnsupportedOperationException(m.getName());
        }));

        XxlJobInfo jobInfo = new XxlJobInfo();
        jobInfo.setJobGroup(1);
        jobInfo.setName("csrf-rce-demo");
        jobInfo.setAuthor("probe");
        jobInfo.setScheduleType("FIX_RATE");
        jobInfo.setScheduleConf("3600");
        jobInfo.setMisfireStrategy("FIRE_ONCE_NOW");
        jobInfo.setExecutorRouteStrategy("FIRST");
        jobInfo.setExecutorHandler("demoJobHandler");
        jobInfo.setExecutorBlockStrategy("SERIAL_EXECUTION");
        jobInfo.setGlueType("GLUE_GROOVY");
        jobInfo.setGlueSource("class X {}");
        // attacker-supplied scheduling state from the issue's GET request
        jobInfo.setTriggerStatus(TriggerStatus.RUNNING.getValue());
        jobInfo.setTriggerLastTime(12345L);
        jobInfo.setTriggerNextTime(0L);

        LoginInfo loginInfo = new LoginInfo();
        loginInfo.setUserName("admin");

        Response<String> response = service.add(jobInfo, loginInfo);

        assertTrue(response.isSuccess());
        assertEquals(TriggerStatus.STOPPED.getValue(), saved.get().getTriggerStatus(),
                "new job must be created stopped regardless of request parameters");
        assertEquals(0L, saved.get().getTriggerLastTime());
        assertEquals(0L, saved.get().getTriggerNextTime());
    }

    @Test
    public void stateChangingEndpointsArePostOnly() throws Exception {
        for (String methodName : new String[]{"add", "update", "delete", "pause", "start", "triggerJob"}) {
            Method method = null;
            for (Method candidate : JobInfoController.class.getDeclaredMethods()) {
                if (candidate.getName().equals(methodName)) {
                    method = candidate;
                }
            }
            RequestMapping mapping = method.getAnnotation(RequestMapping.class);
            assertEquals(1, mapping.method().length, methodName + " must restrict the HTTP method");
            assertEquals(RequestMethod.POST, mapping.method()[0],
                    methodName + " must not be reachable via GET (CSRF)");
        }
    }
}
