package com.velopitch.common.error;

import lombok.Builder;

import java.util.Map;

@Builder
public record ApiError(
        String code,
        String message,
        Map<String, Object> details,
        String traceId
) {}
