package com.velopitch.common.error;

import java.util.Map;

public record ApiError(
        String code,
        String message,
        Map<String, Object> details,
        String traceId
) {}
