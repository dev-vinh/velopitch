package com.velopitch.admin.web;

import com.velopitch.common.repo.AuditLogRepository;
import com.velopitch.identity.domain.User;
import com.velopitch.identity.repo.UserRepository;
import lombok.Builder;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/audit-logs")
@RequiredArgsConstructor
public class AdminAuditController {

    private final AuditLogRepository auditLogRepository;
    private final UserRepository userRepository;

    @Builder
    public record AuditLogDto(
            UUID id,
            String actorEmail,
            String action,
            String entityType,
            String entityId,
            Map<String, Object> beforeState,
            Map<String, Object> afterState,
            String ip,
            Instant at
    ) {}

    @GetMapping
    public List<AuditLogDto> list() {
        return auditLogRepository.findTop100ByOrderByAtDesc().stream()
                .map(l -> {
                    String email = Optional.ofNullable(l.getActorUserId())
                            .map(actorId -> userRepository.findById(actorId)
                                    .map(User::getEmail)
                                    .orElseGet(actorId::toString))
                            .orElse("system");
                    return AuditLogDto.builder()
                            .id(l.getId())
                            .actorEmail(email)
                            .action(l.getAction())
                            .entityType(l.getEntityType())
                            .entityId(l.getEntityId())
                            .beforeState(l.getBeforeState())
                            .afterState(l.getAfterState())
                            .ip(l.getIp())
                            .at(l.getAt())
                            .build();
                })
                .toList();
    }
}
