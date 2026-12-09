package com.velopitch.settlement.repo;

import com.velopitch.settlement.domain.SettlementItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface SettlementItemRepository extends JpaRepository<SettlementItem, UUID> {
    List<SettlementItem> findBySettlementId(UUID settlementId);
}
