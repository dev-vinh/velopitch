package com.velopitch.common.service;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Supplier;

/**
 * Distributed lock helper powered by Redisson, with a JVM-level ReentrantLock fallback
 * when running isolated tests without Redis.
 */
@Slf4j
@Service
public class DistributedLockHelper {

    private final RedissonClient redissonClient;
    private final ConcurrentHashMap<String, ReentrantLock> localLocks = new ConcurrentHashMap<>();

    public DistributedLockHelper(@Autowired(required = false) RedissonClient redissonClient) {
        this.redissonClient = redissonClient;
    }

    public <T> T executeWithLock(String lockKey, ErrorCode conflictError, Supplier<T> action) {
        if (redissonClient != null) {
            try {
                RLock rLock = redissonClient.getLock("velopitch:lock:" + lockKey);
                boolean acquired = rLock.tryLock(3, 15, TimeUnit.SECONDS);
                if (!acquired) {
                    throw new BusinessException(conflictError);
                }
                try {
                    return action.get();
                } finally {
                    if (rLock.isHeldByCurrentThread()) {
                        rLock.unlock();
                    }
                }
            } catch (BusinessException be) {
                throw be;
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                throw new BusinessException(conflictError);
            } catch (Exception ex) {
                log.debug("Redisson lock fallback for key {}: {}", lockKey, ex.getMessage());
            }
        }

        ReentrantLock local = localLocks.computeIfAbsent(lockKey, k -> new ReentrantLock());
        try {
            if (!local.tryLock(3, TimeUnit.SECONDS)) {
                throw new BusinessException(conflictError);
            }
            try {
                return action.get();
            } finally {
                local.unlock();
            }
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            throw new BusinessException(conflictError);
        }
    }
}
