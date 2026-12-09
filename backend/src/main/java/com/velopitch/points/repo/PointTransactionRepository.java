package com.velopitch.points.repo;

import com.velopitch.points.domain.PointTransaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PointTransactionRepository extends JpaRepository<PointTransaction, UUID> {
    List<PointTransaction> findTop100ByOwnerUserIdOrderByCreatedAtDesc(UUID ownerUserId);
    Optional<PointTransaction> findFirstByMatchIdAndTypeOrderByCreatedAtDesc(UUID matchId, com.velopitch.points.domain.PointTxType type);
}
