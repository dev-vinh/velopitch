package com.velopitch.wallet.repo;

import com.velopitch.wallet.domain.LedgerJournal;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface LedgerJournalRepository extends JpaRepository<LedgerJournal, UUID> {
    List<LedgerJournal> findTop100ByOrderByPostedAtDesc();
}
