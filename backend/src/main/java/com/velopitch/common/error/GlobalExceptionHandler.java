package com.velopitch.common.error;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ApiError> handleBusiness(BusinessException ex) {
        ErrorCode code = ex.getErrorCode();
        return ResponseEntity.status(code.getHttpStatus())
                .body(ApiError.builder()
                        .code(code.name())
                        .message(ex.getMessage())
                        .details(ex.getDetails())
                        .traceId(shortTrace())
                        .build());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiError> handleValidation(MethodArgumentNotValidException ex) {
        Map<String, Object> details = new HashMap<>();
        for (FieldError fe : ex.getBindingResult().getFieldErrors()) {
            details.put(fe.getField(), fe.getDefaultMessage());
        }
        return ResponseEntity.badRequest()
                .body(ApiError.builder()
                        .code(ErrorCode.VALIDATION_ERROR.name())
                        .message(ErrorCode.VALIDATION_ERROR.getDefaultMessage())
                        .details(details)
                        .traceId(shortTrace())
                        .build());
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiError> handleAccessDenied(AccessDeniedException ex) {
        return ResponseEntity.status(ErrorCode.FORBIDDEN.getHttpStatus())
                .body(ApiError.builder()
                        .code(ErrorCode.FORBIDDEN.name())
                        .message(ErrorCode.FORBIDDEN.getDefaultMessage())
                        .details(Map.of())
                        .traceId(shortTrace())
                        .build());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiError> handleGeneric(Exception ex) {
        String traceId = shortTrace();
        log.error("Unhandled error traceId={}", traceId, ex);
        return ResponseEntity.internalServerError()
                .body(ApiError.builder()
                        .code(ErrorCode.INTERNAL_ERROR.name())
                        .message(ErrorCode.INTERNAL_ERROR.getDefaultMessage())
                        .details(Map.of())
                        .traceId(traceId)
                        .build());
    }

    private String shortTrace() {
        return UUID.randomUUID().toString().substring(0, 12);
    }
}
