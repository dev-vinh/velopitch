package com.velopitch.mcp.repo;

import com.velopitch.mcp.domain.McpApiKey;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface McpApiKeyRepository extends JpaRepository<McpApiKey, UUID> {
    List<McpApiKey> findByOwnerUserIdOrderByCreatedAtDesc(UUID ownerUserId);
}
