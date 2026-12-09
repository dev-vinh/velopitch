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
        AuditLog log = AuditLog.builder()
                .id(UUID.randomUUID())
                .actorUserId(actorUserId)
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .beforeState(beforeState)
                .afterState(afterState)
                .ip(ip)
                .at(Instant.now())
                .build();
        auditLogRepository.save(log);
    }
}
