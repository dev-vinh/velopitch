package com.velopitch.mcp.service;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.common.service.AuditLogService;
import com.velopitch.field.service.FieldService;
import com.velopitch.identity.service.AuthService;
import com.velopitch.mcp.domain.McpApiKey;
import com.velopitch.mcp.repo.McpApiKeyRepository;
import lombok.Builder;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class McpKeyService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final McpApiKeyRepository keyRepository;
    private final FieldService fieldService;
    private final AuditLogService auditLogService;

    @Builder
    public record McpApiKeyDto(
            UUID id,
            String label,
            String maskedKey,
            String plainKeyOnce,
            Instant lastUsedAt,
            Instant revokedAt,
            Instant createdAt
    ) {}

    @Transactional(readOnly = true)
    public List<McpApiKeyDto> listKeys(UUID ownerUserId) {
        return keyRepository.findByOwnerUserIdOrderByCreatedAtDesc(ownerUserId).stream()
                .map(k -> toDto(k, null))
                .toList();
    }

    @Transactional
    public McpApiKeyDto createKey(UUID ownerUserId, String label, String ip) {
        fieldService.ensureOwnerApproved(ownerUserId);
        byte[] bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        String hex = HexFormat.of().formatHex(bytes);
        String plainKey = "vp_mcp_live_" + hex;
        String hash = AuthService.sha256Hex(plainKey);

        McpApiKey entity = keyRepository.save(McpApiKey.builder()
                .id(UUID.randomUUID())
                .ownerUserId(ownerUserId)
                .keyHash(hash)
                .label(label.trim())
                .createdAt(Instant.now())
                .build());

        auditLogService.record(ownerUserId, "CREATE_MCP_KEY", "MCP_API_KEY", entity.getId().toString(),
                null, Map.of("label", entity.getLabel()), ip);

        return toDto(entity, plainKey);
    }

    @Transactional
    public void revokeKey(UUID ownerUserId, UUID keyId, String ip) {
        McpApiKey entity = keyRepository.findById(keyId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (!entity.getOwnerUserId().equals(ownerUserId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        if (entity.getRevokedAt() == null) {
            entity.setRevokedAt(Instant.now());
            keyRepository.save(entity);
            auditLogService.record(ownerUserId, "REVOKE_MCP_KEY", "MCP_API_KEY", entity.getId().toString(),
                    Map.of("revoked", false), Map.of("revoked", true), ip);
        }
    }

    private McpApiKeyDto toDto(McpApiKey k, String plainKeyOnce) {
        String suffix = k.getKeyHash().length() >= 4
                ? k.getKeyHash().substring(k.getKeyHash().length() - 4)
                : "****";
        return McpApiKeyDto.builder()
                .id(k.getId())
                .label(k.getLabel())
                .maskedKey("vp_mcp_live_••••••••" + suffix)
                .plainKeyOnce(plainKeyOnce)
                .lastUsedAt(k.getLastUsedAt())
                .revokedAt(k.getRevokedAt())
                .createdAt(k.getCreatedAt())
                .build();
    }
}
