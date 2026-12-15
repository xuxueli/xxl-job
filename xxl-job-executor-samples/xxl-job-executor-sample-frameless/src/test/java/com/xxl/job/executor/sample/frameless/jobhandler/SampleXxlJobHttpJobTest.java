package com.xxl.job.executor.sample.frameless.jobhandler;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class SampleXxlJobHttpJobTest {

    private final SampleXxlJob sampleXxlJob = new SampleXxlJob();

    @Test
    void allowsExactAllowListedOrigins() {
        assertTrue(sampleXxlJob.isValidDomain("http://www.baidu.com"));
        assertTrue(sampleXxlJob.isValidDomain("http://www.baidu.com/"));
        assertTrue(sampleXxlJob.isValidDomain("http://cn.bing.com/search?q=xxl-job"));
        assertTrue(sampleXxlJob.isValidDomain("HTTP://WWW.BAIDU.COM/"));
    }

    @Test
    void rejectsAllowListBypasses() {
        assertFalse(sampleXxlJob.isValidDomain("http://www.baidu.com@127.0.0.1:8080/auth/login"));
        assertFalse(sampleXxlJob.isValidDomain("http://www.baidu.com:80@127.0.0.1/"));
        assertFalse(sampleXxlJob.isValidDomain("http://www.baidu.com.attacker.example/"));
        assertFalse(sampleXxlJob.isValidDomain("http://www.baidu.comevil.example/"));
        assertFalse(sampleXxlJob.isValidDomain("http://www.baidu.com@169.254.169.254/latest/meta-data/"));
    }

    @Test
    void rejectsDisallowedUrls() {
        assertFalse(sampleXxlJob.isValidDomain("https://www.baidu.com/"));
        assertFalse(sampleXxlJob.isValidDomain("ftp://www.baidu.com/"));
        assertFalse(sampleXxlJob.isValidDomain("http://127.0.0.1:8080/"));
        assertFalse(sampleXxlJob.isValidDomain("http://169.254.169.254/latest/meta-data/"));
        assertFalse(sampleXxlJob.isValidDomain("http://"));
        assertFalse(sampleXxlJob.isValidDomain("not a url"));
        assertFalse(sampleXxlJob.isValidDomain(""));
        assertFalse(sampleXxlJob.isValidDomain(null));
    }
}
