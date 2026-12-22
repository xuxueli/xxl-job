package com.xxl.job.admin.framework.controller;

import com.xxl.job.admin.business.mapper.XxlJobGroupMapper;
import com.xxl.job.admin.business.mapper.XxlJobInfoMapper;
import com.xxl.job.admin.business.mapper.XxlJobLogGlueMapper;
import com.xxl.job.admin.business.mapper.XxlJobLogMapper;
import com.xxl.job.admin.business.model.XxlJobGroup;
import com.xxl.job.admin.business.model.XxlJobInfo;
import com.xxl.job.admin.business.model.XxlJobLog;
import com.xxl.job.admin.business.model.XxlJobLogGlue;
import com.xxl.job.admin.business.model.dto.XxlJobLogDTO;
import com.xxl.job.admin.business.scheduler.config.XxlJobAdminBootstrap;
import com.xxl.job.admin.business.scheduler.misfire.MisfireStrategyEnum;
import com.xxl.job.admin.business.scheduler.route.ExecutorRouteStrategyEnum;
import com.xxl.job.admin.business.scheduler.type.ScheduleTypeEnum;
import com.xxl.job.admin.business.service.XxlJobService;
import com.xxl.job.admin.framework.constant.Consts;
import com.xxl.job.admin.framework.util.I18nUtil;
import com.xxl.job.admin.framework.util.JobGroupPermissionUtil;
import com.xxl.job.core.constant.ExecutorBlockStrategyEnum;
import com.xxl.job.core.glue.GlueTypeEnum;
import com.xxl.sso.core.annotation.XxlSso;
import com.xxl.sso.core.helper.XxlSsoHelper;
import com.xxl.sso.core.model.LoginInfo;
import com.xxl.tool.core.StringTool;
import com.xxl.tool.response.Response;
import jakarta.annotation.Resource;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.servlet.view.RedirectView;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Entry & lightweight read-only JSON endpoints for the Modern UI (/v2/).
 */
@Controller
public class ModernUiController {

    private static final String ADMIN_VERSION = "3.5.1";
    private static final String MODERN_INDEX_CLASSPATH = "static/v2/index.html";

    @Value("${xxl.job.i18n:zh_CN}")
    private String configuredI18n;

    @Resource
    private XxlJobGroupMapper xxlJobGroupMapper;
    @Resource
    private XxlJobInfoMapper xxlJobInfoMapper;
    @Resource
    private XxlJobLogMapper xxlJobLogMapper;
    @Resource
    private XxlJobLogGlueMapper xxlJobLogGlueMapper;
    @Resource
    private XxlJobService xxlJobService;

    @GetMapping("/v2")
    @XxlSso(login = false)
    public RedirectView redirectToSlash() {
        return new RedirectView("/v2/", true);
    }

    @GetMapping({"/v2/", "/v2/index.html", "/v2/login"})
    @XxlSso(login = false)
    public ResponseEntity<byte[]> index() throws IOException {
        ClassPathResource resource = new ClassPathResource(MODERN_INDEX_CLASSPATH);
        if (!resource.exists()) {
            String html = "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"UTF-8\">"
                    + "<title>XXL-JOB Modern UI Not Built</title></head>"
                    + "<body style=\"font-family:system-ui,-apple-system,sans-serif;padding:2rem;line-height:1.6;color:#1f2937\">"
                    + "<h2>XXL-JOB Modern UI (/v2/) is not built yet</h2>"
                    + "<p>The embedded frontend bundle (<code>classpath:" + MODERN_INDEX_CLASSPATH + "</code>) was not found.</p>"
                    + "<p>Build the frontend in <code>xxl-job-admin/frontend</code> (<code>npm install &amp;&amp; npm run build</code>) "
                    + "and rebuild <code>xxl-job-admin</code>, or access the Vite dev server directly.</p>"
                    + "<p><a href=\"../\">Return to Legacy Console</a></p>"
                    + "</body></html>";
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .contentType(new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8))
                    .cacheControl(CacheControl.noStore())
                    .body(html.getBytes(StandardCharsets.UTF_8));
        }

        byte[] content = resource.getContentAsByteArray();
        return ResponseEntity.ok()
                .contentType(new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8))
                .cacheControl(CacheControl.noStore())
                .body(content);
    }

    @GetMapping("/v2/api/me")
    @ResponseBody
    @XxlSso(login = false)
    public Response<Map<String, Object>> me(HttpServletRequest request, HttpServletResponse response) {
        Response<LoginInfo> loginInfoResponse = XxlSsoHelper.loginCheckWithCookie(request, response);
        boolean authenticated = loginInfoResponse != null
                && loginInfoResponse.isSuccess()
                && loginInfoResponse.getData() != null;

        String serverI18n = XxlJobAdminBootstrap.getInstance() != null
                ? XxlJobAdminBootstrap.getInstance().getI18n()
                : configuredI18n;

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("authenticated", authenticated);
        result.put("contextPath", request.getContextPath() != null ? request.getContextPath() : "");
        result.put("version", ADMIN_VERSION);
        result.put("serverI18n", serverI18n);

        if (authenticated) {
            LoginInfo loginInfo = loginInfoResponse.getData();
            result.put("userId", loginInfo.getUserId());
            result.put("username", loginInfo.getUserName());
            result.put("isAdmin", XxlSsoHelper.hasRole(loginInfo, Consts.ADMIN_ROLE).isSuccess());
            result.put("permissionGroupIds", parsePermissionGroupIds(loginInfo));
        }

        return Response.ofSuccess(result);
    }

    @GetMapping("/v2/api/bootstrap")
    @ResponseBody
    @XxlSso
    public Response<Map<String, Object>> bootstrap(HttpServletRequest request) {
        List<XxlJobGroup> allGroups = xxlJobGroupMapper.findAll();
        if (allGroups == null) {
            allGroups = Collections.emptyList();
        }
        List<XxlJobGroup> permittedGroups = JobGroupPermissionUtil.filterJobGroupByPermission(request, allGroups);

        Response<LoginInfo> loginInfoResponse = XxlSsoHelper.loginCheckWithAttr(request);
        boolean isAdmin = loginInfoResponse != null
                && loginInfoResponse.isSuccess()
                && loginInfoResponse.getData() != null
                && XxlSsoHelper.hasRole(loginInfoResponse.getData(), Consts.ADMIN_ROLE).isSuccess();

        Map<String, Object> enums = new LinkedHashMap<>();
        enums.put("scheduleTypes", buildScheduleTypes());
        enums.put("misfireStrategies", buildMisfireStrategies());
        enums.put("routeStrategies", buildRouteStrategies());
        enums.put("blockStrategies", buildBlockStrategies());
        enums.put("glueTypes", buildGlueTypes());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("jobGroups", permittedGroups);
        result.put("allJobGroups", isAdmin ? allGroups : permittedGroups);
        result.put("dashboard", xxlJobService.dashboardInfo());
        result.put("enums", enums);

        return Response.ofSuccess(result);
    }

    @GetMapping("/v2/api/jobs-by-group")
    @ResponseBody
    @XxlSso
    public Response<List<XxlJobInfo>> jobsByGroup(HttpServletRequest request,
                                                  @RequestParam(defaultValue = "0") int jobGroup) {
        if (jobGroup > 0) {
            JobGroupPermissionUtil.validJobGroupPermission(request, jobGroup);
            List<XxlJobInfo> jobs = xxlJobInfoMapper.getJobsByGroup(jobGroup);
            return Response.ofSuccess(jobs != null ? jobs : Collections.emptyList());
        }

        List<XxlJobGroup> allGroups = xxlJobGroupMapper.findAll();
        List<XxlJobGroup> permittedGroups = allGroups != null
                ? JobGroupPermissionUtil.filterJobGroupByPermission(request, allGroups)
                : Collections.emptyList();

        List<XxlJobInfo> aggregated = new ArrayList<>();
        for (XxlJobGroup group : permittedGroups) {
            List<XxlJobInfo> groupJobs = xxlJobInfoMapper.getJobsByGroup(group.getId());
            if (groupJobs != null) {
                aggregated.addAll(groupJobs);
            }
        }
        return Response.ofSuccess(aggregated);
    }

    @GetMapping("/v2/api/jobcode")
    @ResponseBody
    @XxlSso
    public Response<Map<String, Object>> jobCode(HttpServletRequest request,
                                                 @RequestParam("jobId") int jobId) {
        XxlJobInfo jobInfo = xxlJobInfoMapper.loadById(jobId);
        if (jobInfo == null) {
            return Response.ofFail(I18nUtil.getString("jobinfo_glue_jobid_invalid"));
        }
        if (GlueTypeEnum.BEAN == GlueTypeEnum.match(jobInfo.getGlueType())) {
            return Response.ofFail(I18nUtil.getString("jobinfo_glue_gluetype_invalid"));
        }

        JobGroupPermissionUtil.validJobGroupPermission(request, jobInfo.getJobGroup());

        List<XxlJobLogGlue> jobLogGlues = xxlJobLogGlueMapper.findByJobId(jobId);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("jobInfo", jobInfo);
        result.put("jobLogGlues", jobLogGlues != null ? jobLogGlues : Collections.emptyList());
        return Response.ofSuccess(result);
    }

    @GetMapping("/v2/api/log-detail")
    @ResponseBody
    @XxlSso
    public Response<Map<String, Object>> logDetail(HttpServletRequest request,
                                                   @RequestParam("id") long id) {
        XxlJobLog jobLog = xxlJobLogMapper.load(id);
        if (jobLog == null) {
            return Response.ofFail(I18nUtil.getString("joblog_logid_invalid"));
        }

        JobGroupPermissionUtil.validJobGroupPermission(request, jobLog.getJobGroup());

        XxlJobInfo jobInfo = xxlJobInfoMapper.loadById(jobLog.getJobId());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("log", new XxlJobLogDTO(jobLog));
        result.put("jobInfo", jobInfo);
        return Response.ofSuccess(result);
    }

    private List<Integer> parsePermissionGroupIds(LoginInfo loginInfo) {
        if (loginInfo == null || loginInfo.getExtraInfo() == null) {
            return Collections.emptyList();
        }
        String raw = loginInfo.getExtraInfo().get("jobGroups");
        if (StringTool.isBlank(raw)) {
            return Collections.emptyList();
        }
        List<Integer> ids = new ArrayList<>();
        for (String token : StringTool.split(raw, ",")) {
            if (StringTool.isNotBlank(token)) {
                try {
                    ids.add(Integer.parseInt(token.trim()));
                } catch (NumberFormatException ignored) {
                    // ignore malformed permission entry
                }
            }
        }
        return ids;
    }

    private List<Map<String, Object>> buildScheduleTypes() {
        List<Map<String, Object>> list = new ArrayList<>();
        for (ScheduleTypeEnum item : ScheduleTypeEnum.values()) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("value", item.name());
            entry.put("label", item.getTitle());
            list.add(entry);
        }
        return list;
    }

    private List<Map<String, Object>> buildMisfireStrategies() {
        List<Map<String, Object>> list = new ArrayList<>();
        for (MisfireStrategyEnum item : MisfireStrategyEnum.values()) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("value", item.name());
            entry.put("label", item.getTitle());
            list.add(entry);
        }
        return list;
    }

    private List<Map<String, Object>> buildRouteStrategies() {
        List<Map<String, Object>> list = new ArrayList<>();
        for (ExecutorRouteStrategyEnum item : ExecutorRouteStrategyEnum.values()) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("value", item.name());
            entry.put("label", item.getTitle());
            list.add(entry);
        }
        return list;
    }

    private List<Map<String, Object>> buildBlockStrategies() {
        List<Map<String, Object>> list = new ArrayList<>();
        for (ExecutorBlockStrategyEnum item : ExecutorBlockStrategyEnum.values()) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("value", item.name());
            entry.put("label", item.getTitle());
            list.add(entry);
        }
        return list;
    }

    private List<Map<String, Object>> buildGlueTypes() {
        List<Map<String, Object>> list = new ArrayList<>();
        for (GlueTypeEnum item : GlueTypeEnum.values()) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("value", item.name());
            entry.put("desc", item.getDesc());
            entry.put("isScript", item.isScript());
            entry.put("suffix", item.getSuffix());
            list.add(entry);
        }
        return list;
    }

}
