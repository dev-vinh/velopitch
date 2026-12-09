package com.velopitch.common.service;

import com.velopitch.common.entity.AuditLog;
import com.velopitch.common.repo.AuditLogRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuditLogService {

    private final AuditLogRepository auditLogRepository;

    public void record(UUID actorUserId,
                       String action,
                       String entityType,
                       String entityId,
                       Map<String, Object> beforeState,
                       Map<String, Object> afterState,
                       String ip) {
        AuditLog log = new AuditLog();
        log.setId(UUID.randomUUID());
        log.setActorUserId(actorUserId);
        log.setAction(action);
        log.setEntityType(entityType);
        log.setEntityId(entityId);
        log.setBeforeState(beforeState);
        log.setAfterState(afterState);
        log.setIp(ip);
        log.setAt(Instant.now());
        auditLogRepository.save(log);
    }
}
