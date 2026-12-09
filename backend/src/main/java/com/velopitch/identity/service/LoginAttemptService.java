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
import java.util.Optional;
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
            Optional.ofNullable(redisTemplate.opsForValue().increment(key))
                    .filter(count -> count == 1L)
                    .ifPresent(count -> redisTemplate.expire(key, ttl));
        } catch (Exception ex) {
            log.debug("Redis unavailable for login attempt tracking, using local fallback: {}", ex.getMessage());
            Instant now = Instant.now();
            fallbackAttempts.compute(key, (k, existing) -> Optional.ofNullable(existing)
                    .filter(e -> !e.expiresAt().isBefore(now))
                    .map(e -> new LocalAttempt(e.count() + 1, e.expiresAt()))
                    .orElseGet(() -> new LocalAttempt(1, now.plus(ttl))));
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
            return Optional.ofNullable(redisTemplate.opsForValue().get(key))
                    .map(Integer::parseInt)
                    .orElse(0);
        } catch (Exception ex) {
            return Optional.ofNullable(fallbackAttempts.get(key))
                    .filter(local -> !local.expiresAt().isBefore(Instant.now()))
                    .map(LocalAttempt::count)
                    .orElseGet(() -> {
                        fallbackAttempts.remove(key);
                        return 0;
                    });
        }
    }

    private String buildKey(String email, String ip) {
        String normalizedEmail = Optional.ofNullable(email)
                .map(e -> e.trim().toLowerCase())
                .orElse("unknown");
        String normalizedIp = Optional.ofNullable(ip)
                .map(String::trim)
                .orElse("unknown");
        return KEY_PREFIX + normalizedEmail + ":" + normalizedIp;
    }
}
