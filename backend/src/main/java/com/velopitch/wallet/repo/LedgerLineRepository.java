package com.velopitch.wallet.repo;

import com.velopitch.wallet.domain.LedgerLine;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface LedgerLineRepository extends JpaRepository<LedgerLine, UUID> {
    List<LedgerLine> findByJournalId(UUID journalId);
    List<LedgerLine> findByAccountIdOrderByIdDesc(UUID accountId);
}
