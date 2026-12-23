package com.xxl.job.admin.framework.web.modern;

import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.time.Duration;

/**
 * Static resource configuration for the Modern UI (/v2/) SPA assets.
 *
 * <p>Because {@code application.properties} sets {@code spring.mvc.static-path-pattern=/static/**},
 * Vite-built assets placed under {@code classpath:/static/v2/} need explicit resource handlers
 * so they can be served cleanly under {@code /v2/assets/**} and {@code /v2/favicon.svg}.
 */
@Configuration
public class ModernUiWebMvcConfig implements WebMvcConfigurer {

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/v2/assets/**")
                .addResourceLocations("classpath:/static/v2/assets/")
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable());

        registry.addResourceHandler("/v2/*.svg", "/v2/*.ico", "/v2/*.png", "/v2/*.webmanifest")
                .addResourceLocations("classpath:/static/v2/")
                .setCacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic());
    }

}
