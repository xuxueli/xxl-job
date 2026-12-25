package com.xxl.job.admin.business.controller;

import com.xxl.job.admin.business.mapper.XxlJobGroupMapper;
import com.xxl.job.admin.business.mapper.XxlJobRegistryMapper;
import com.xxl.job.admin.business.model.XxlJobGroup;
import com.xxl.tool.response.Response;
import org.junit.jupiter.api.Test;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;

import java.lang.reflect.Field;
import java.lang.reflect.Proxy;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Regression tests for #4060: accessToken was stored without server-side
 * validation and rendered unescaped in the job group list (stored XSS),
 * and /jobgroup/update accepted GET (CSRF via top-level navigation).
 */
public class JobGroupControllerAccessTokenTest {

    private static final String XSS_PAYLOAD = "<img src=x onerror=alert(document.domain)>";

    private JobGroupController controller(AtomicInteger saveCount, AtomicInteger updateCount) throws Exception {
        XxlJobGroupMapper groupMapper = (XxlJobGroupMapper) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{XxlJobGroupMapper.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "save" -> {
                        saveCount.incrementAndGet();
                        yield 1;
                    }
                    case "update" -> {
                        updateCount.incrementAndGet();
                        yield 1;
                    }
                    case "load" -> new XxlJobGroup();
                    default -> null;
                });
        XxlJobRegistryMapper registryMapper = (XxlJobRegistryMapper) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{XxlJobRegistryMapper.class},
                (proxy, method, args) -> List.of());

        JobGroupController controller = new JobGroupController();
        controller.xxlJobGroupMapper = groupMapper;
        Field registryField = JobGroupController.class.getDeclaredField("xxlJobRegistryMapper");
        registryField.setAccessible(true);
        registryField.set(controller, registryMapper);
        return controller;
    }

    private XxlJobGroup group(String accessToken) {
        XxlJobGroup group = new XxlJobGroup();
        group.setId(1);
        group.setAppname("xxl-job-executor-sample");
        group.setName("sample group");
        group.setAddressType(0);
        group.setAccessToken(accessToken);
        return group;
    }

    @Test
    public void insertRejectsHtmlAccessToken() throws Exception {
        AtomicInteger saveCount = new AtomicInteger();
        Response<String> response = controller(saveCount, new AtomicInteger()).insert(group(XSS_PAYLOAD));
        assertFalse(response.isSuccess());
        assertEquals(0, saveCount.get());
    }

    @Test
    public void updateRejectsHtmlAccessToken() throws Exception {
        AtomicInteger updateCount = new AtomicInteger();
        Response<String> response = controller(new AtomicInteger(), updateCount).update(group(XSS_PAYLOAD));
        assertFalse(response.isSuccess());
        assertEquals(0, updateCount.get());
    }

    @Test
    public void validAndBlankAccessTokensStillWork() throws Exception {
        AtomicInteger saveCount = new AtomicInteger();
        AtomicInteger updateCount = new AtomicInteger();
        JobGroupController controller = controller(saveCount, updateCount);
        assertTrue(controller.insert(group("default_token")).isSuccess());
        assertTrue(controller.update(group("token_123")).isSuccess());
        assertTrue(controller.update(group(null)).isSuccess());
        assertEquals(1, saveCount.get());
        assertEquals(2, updateCount.get());
    }

    @Test
    public void stateChangingEndpointsArePostOnly() throws Exception {
        for (String name : new String[]{"insert", "update", "delete"}) {
            RequestMapping mapping = java.util.Arrays.stream(JobGroupController.class.getDeclaredMethods())
                    .filter(m -> m.getName().equals(name))
                    .findFirst().orElseThrow()
                    .getAnnotation(RequestMapping.class);
            assertArrayEquals(new RequestMethod[]{RequestMethod.POST}, mapping.method(), name);
        }
    }
}
