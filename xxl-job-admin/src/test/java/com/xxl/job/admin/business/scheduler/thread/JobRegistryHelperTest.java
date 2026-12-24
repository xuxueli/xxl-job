package com.xxl.job.admin.business.scheduler.thread;

import com.xxl.job.admin.business.mapper.XxlJobGroupMapper;
import com.xxl.job.admin.business.model.XxlJobGroup;
import com.xxl.job.admin.business.scheduler.config.XxlJobAdminBootstrap;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;

/**
 * Regression test: a job group inserted into the database must be visible to
 * {@link JobRegistryHelper#loadByAppName(String)} immediately, without waiting
 * for the periodic registry-monitor cache refresh (up to BEAT_TIMEOUT seconds),
 * otherwise OpenAPI calls right after group creation fail with
 * "accessToken or appname invalid".
 */
public class JobRegistryHelperTest {

    private final List<XxlJobGroup> db = new ArrayList<>();
    private JobRegistryHelper helper;
    private Object previousBootstrap;

    @BeforeEach
    public void setUp() throws Exception {
        XxlJobGroupMapper mapper = (XxlJobGroupMapper) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{XxlJobGroupMapper.class},
                (proxy, method, args) -> {
                    switch (method.getName()) {
                        case "findAll":
                            return new ArrayList<>(db);
                        case "load":
                            return db.stream().filter(g -> g.getId() == (Integer) args[0]).findFirst().orElse(null);
                        case "loadByAppname":
                            return db.stream().filter(g -> g.getAppname().equals(args[0])).findFirst().orElse(null);
                        default:
                            throw new UnsupportedOperationException(method.getName());
                    }
                });

        XxlJobAdminBootstrap bootstrap = new XxlJobAdminBootstrap();
        Field mapperField = XxlJobAdminBootstrap.class.getDeclaredField("xxlJobGroupMapper");
        mapperField.setAccessible(true);
        mapperField.set(bootstrap, mapper);

        Field instanceField = XxlJobAdminBootstrap.class.getDeclaredField("adminConfig");
        instanceField.setAccessible(true);
        previousBootstrap = instanceField.get(null);
        instanceField.set(null, bootstrap);

        helper = new JobRegistryHelper();
    }

    @AfterEach
    public void tearDown() throws Exception {
        Field instanceField = XxlJobAdminBootstrap.class.getDeclaredField("adminConfig");
        instanceField.setAccessible(true);
        instanceField.set(null, previousBootstrap);
    }

    private XxlJobGroup group(int id, String appname, String accessToken) {
        XxlJobGroup group = new XxlJobGroup();
        group.setId(id);
        group.setAppname(appname);
        group.setName(appname);
        group.setAccessToken(accessToken);
        return group;
    }

    @Test
    public void loadByAppNameFallsBackToDatabaseOnCacheMiss() {
        // group just inserted (e.g. via /jobgroup/insert), monitor thread has not refreshed the cache yet
        db.add(group(1, "test-executor", "test-token"));

        XxlJobGroup loaded = helper.loadByAppName("test-executor");
        Assertions.assertNotNull(loaded);
        Assertions.assertEquals("test-token", loaded.getAccessToken());
        // and it is cached afterwards, also by id
        Assertions.assertNotNull(helper.load(1));
    }

    @Test
    public void loadFallsBackToDatabaseOnCacheMiss() {
        db.add(group(2, "another-executor", "token-2"));

        XxlJobGroup loaded = helper.load(2);
        Assertions.assertNotNull(loaded);
        Assertions.assertEquals("another-executor", loaded.getAppname());
    }

    @Test
    public void refreshGroupCachePicksUpInsertUpdateAndDelete() {
        helper.refreshGroupCache();
        Assertions.assertNull(helper.loadByAppName("test-executor"));

        db.add(group(1, "test-executor", "test-token"));
        helper.refreshGroupCache();
        Assertions.assertEquals("test-token", helper.loadByAppName("test-executor").getAccessToken());

        db.get(0).setAccessToken("rotated-token");
        helper.refreshGroupCache();
        Assertions.assertEquals("rotated-token", helper.loadByAppName("test-executor").getAccessToken());

        db.clear();
        helper.refreshGroupCache();
        Assertions.assertNull(helper.loadByAppName("test-executor"));
        Assertions.assertNull(helper.load(1));
    }

    @Test
    public void unknownGroupStillReturnsNull() {
        Assertions.assertNull(helper.loadByAppName("no-such-executor"));
        Assertions.assertNull(helper.load(999));
        Assertions.assertNull(helper.loadByAppName(null));
    }
}
