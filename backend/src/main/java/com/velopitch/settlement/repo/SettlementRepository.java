package com.velopitch.settlement.repo;

import com.velopitch.settlement.domain.Settlement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SettlementRepository extends JpaRepository<Settlement, UUID> {
    List<Settlement> findByOwnerUserIdOrderByPeriodStartDesc(UUID ownerUserId);
}
