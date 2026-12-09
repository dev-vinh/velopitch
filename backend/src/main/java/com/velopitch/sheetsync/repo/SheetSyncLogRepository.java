package com.velopitch.sheetsync.repo;

import com.velopitch.sheetsync.domain.SheetSyncLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SheetSyncLogRepository extends JpaRepository<SheetSyncLog, UUID> {
    List<SheetSyncLog> findTop20ByConnectionIdOrderByAtDesc(UUID connectionId);
}
