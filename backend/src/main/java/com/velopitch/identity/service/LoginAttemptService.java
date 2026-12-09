package com.velopitch.identity.service;

import com.velopitch.common.config.AppProperties;
import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Redis-backed brute-force protection for /api/v1/auth/login.
 * Locks an email+IP pair after N consecutive failed attempts for a configurable window.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class LoginAttemptService {

    private static final String KEY_PREFIX = "velopitch:auth:fail:";

    private final StringRedisTemplate redisTemplate;
    private final AppProperties appProperties;

    // Fallback counter when Redis is unavailable in isolated unit tests
    private final ConcurrentHashMap<String, LocalAttempt> fallbackAttempts = new ConcurrentHashMap<>();

    private record LocalAttempt(int count, Instant expiresAt) {}

    public void checkNotBlocked(String email, String ip) {
        String key = buildKey(email, ip);
        int max = appProperties.getSecurity().getLoginMaxAttempts();
        int current = readAttempts(key);
        if (current >= max) {
            throw new BusinessException(
                    ErrorCode.RATE_LIMITED,
                    "Bạn đã nhập sai mật khẩu quá " + max + " lần. Vui lòng thử lại sau "
                            + appProperties.getSecurity().getLoginLockMinutes() + " phút."
            );
        }
    }

    public void recordFailure(String email, String ip) {
        String key = buildKey(email, ip);
        Duration ttl = Duration.ofMinutes(appProperties.getSecurity().getLoginLockMinutes());
        try {
            Long count = redisTemplate.opsForValue().increment(key);
            if (count != null && count == 1L) {
                redisTemplate.expire(key, ttl);
            }
        } catch (Exception ex) {
            log.debug("Redis unavailable for login attempt tracking, using local fallback: {}", ex.getMessage());
            Instant now = Instant.now();
            fallbackAttempts.compute(key, (k, existing) -> {
                if (existing == null || existing.expiresAt().isBefore(now)) {
                    return new LocalAttempt(1, now.plus(ttl));
                }
                return new LocalAttempt(existing.count() + 1, existing.expiresAt());
            });
        }
    }

    public void recordSuccess(String email, String ip) {
        String key = buildKey(email, ip);
        try {
            redisTemplate.delete(key);
        } catch (Exception ex) {
            log.debug("Redis unavailable clearing login attempts: {}", ex.getMessage());
        }
        fallbackAttempts.remove(key);
    }

    private int readAttempts(String key) {
        try {
            String raw = redisTemplate.opsForValue().get(key);
            return raw == null ? 0 : Integer.parseInt(raw);
        } catch (Exception ex) {
            LocalAttempt local = fallbackAttempts.get(key);
            if (local == null || local.expiresAt().isBefore(Instant.now())) {
                fallbackAttempts.remove(key);
                return 0;
            }
            return local.count();
        }
    }

    private String buildKey(String email, String ip) {
        String normalizedEmail = email == null ? "unknown" : email.trim().toLowerCase();
        String normalizedIp = ip == null ? "unknown" : ip.trim();
        return KEY_PREFIX + normalizedEmail + ":" + normalizedIp;
    }
}
