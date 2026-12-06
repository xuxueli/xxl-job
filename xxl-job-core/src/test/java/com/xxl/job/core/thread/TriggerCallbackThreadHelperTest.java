package com.xxl.job.core.thread;

import com.xxl.job.core.executor.XxlJobExecutor;
import com.xxl.job.core.log.XxlJobFileAppender;
import com.xxl.job.core.openapi.admin.AdminBiz;
import com.xxl.job.core.openapi.admin.dto.CallbackData;
import com.xxl.job.core.openapi.admin.dto.CallbackRequest;
import com.xxl.job.core.openapi.admin.dto.RegistryRequest;
import com.xxl.tool.io.FileTool;
import com.xxl.tool.json.GsonTool;
import com.xxl.tool.response.Response;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.File;
import java.io.IOException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.function.Function;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * a fail-callback file must only be deleted after the callback was accepted by the admin
 */
public class TriggerCallbackThreadHelperTest {

    @TempDir
    static Path logDir;

    @BeforeAll
    static void initLogPath() throws IOException {
        XxlJobFileAppender.initLogPath(logDir.toFile().getPath());
    }

    private final TriggerCallbackThreadHelper helper = new TriggerCallbackThreadHelper();
    private File callbackFile;

    @BeforeEach
    void writeFailCallbackFile() throws IOException {
        List<CallbackData> callbackList = Collections.singletonList(new CallbackData(1L, System.currentTimeMillis(), 200, "ok"));
        callbackFile = new File(XxlJobFileAppender.getCallbackLogPath(), "xxl-job-callback-test.log");
        FileTool.writeString(callbackFile.getPath(), GsonTool.toJson(callbackList));
        assertTrue(callbackFile.exists());
    }

    /**
     * executor with one fake admin, the callback handler decides what the admin answers
     */
    private XxlJobExecutor executorWithAdmin(Function<CallbackRequest, Response<String>> onCallback, List<CallbackRequest> received) {
        XxlJobExecutor executor = new XxlJobExecutor();
        executor.getAdminBizList().add(new AdminBiz() {
            @Override
            public Response<String> callback(CallbackRequest callbackRequest) {
                received.add(callbackRequest);
                return onCallback.apply(callbackRequest);
            }
            @Override
            public Response<String> registry(RegistryRequest registryRequest) {
                return Response.ofSuccess();
            }
            @Override
            public Response<String> registryRemove(RegistryRequest registryRequest) {
                return Response.ofSuccess();
            }
        });
        return executor;
    }

    @Test
    void file_is_deleted_after_callback_succeeded() throws IOException {
        List<CallbackRequest> received = new ArrayList<>();
        XxlJobExecutor executor = executorWithAdmin(request -> Response.ofSuccess(), received);

        helper.retryCallbackFile(callbackFile, executor);

        assertEquals(1, received.size());
        assertFalse(callbackFile.exists());
    }

    @Test
    void file_is_kept_when_admin_answers_fail() throws IOException {
        List<CallbackRequest> received = new ArrayList<>();
        XxlJobExecutor executor = executorWithAdmin(request -> Response.ofFail("admin busy"), received);

        helper.retryCallbackFile(callbackFile, executor);

        assertEquals(1, received.size());
        assertTrue(callbackFile.exists(), "the callback must not be lost when the admin did not accept it");
    }

    @Test
    void file_is_kept_when_admin_is_unreachable() throws IOException {
        List<CallbackRequest> received = new ArrayList<>();
        XxlJobExecutor executor = executorWithAdmin(request -> {
            throw new RuntimeException("connect timed out");
        }, received);

        helper.retryCallbackFile(callbackFile, executor);

        assertEquals(1, received.size());
        assertTrue(callbackFile.exists(), "the callback must not be lost when the admin is unreachable");
    }

    @Test
    void file_still_exists_while_the_callback_request_is_in_flight() throws IOException {
        // the executor may stop or crash while the request is in flight, the file is the only copy of the callback
        List<CallbackRequest> received = new ArrayList<>();
        boolean[] fileExistedDuringRequest = new boolean[1];
        XxlJobExecutor executor = executorWithAdmin(request -> {
            fileExistedDuringRequest[0] = callbackFile.exists();
            return Response.ofSuccess();
        }, received);

        helper.retryCallbackFile(callbackFile, executor);

        assertTrue(fileExistedDuringRequest[0], "the file must not be deleted before the admin accepted the callback");
        assertFalse(callbackFile.exists());
    }

    @Test
    void blank_file_is_deleted() throws IOException {
        FileTool.writeString(callbackFile.getPath(), "");
        List<CallbackRequest> received = new ArrayList<>();
        XxlJobExecutor executor = executorWithAdmin(request -> Response.ofSuccess(), received);

        helper.retryCallbackFile(callbackFile, executor);

        assertEquals(0, received.size());
        assertFalse(callbackFile.exists());
    }
}
