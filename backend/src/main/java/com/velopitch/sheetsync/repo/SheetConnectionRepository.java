package com.velopitch.sheetsync.repo;

import com.velopitch.sheetsync.domain.SheetConnection;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SheetConnectionRepository extends JpaRepository<SheetConnection, UUID> {
    Optional<SheetConnection> findFirstByOwnerUserIdOrderByCreatedAtDesc(UUID ownerUserId);
    Optional<SheetConnection> findByFieldId(UUID fieldId);
    List<SheetConnection> findByStatus(String status);
}
