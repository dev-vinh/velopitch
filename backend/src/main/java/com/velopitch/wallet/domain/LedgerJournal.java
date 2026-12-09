package com.velopitch.wallet.domain;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "ledger_journals")
public class LedgerJournal {

    @Id
    private UUID id;

    @Column(nullable = false, length = 40)
    private String kind;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "reference_type", length = 40)
    private String referenceType;

    @Column(name = "reference_id")
    private UUID referenceId;

    @Column(nullable = false)
    private String description;

    @Column(name = "posted_at", nullable = false, updatable = false)
    private Instant postedAt;

    @Column(name = "reverses_journal_id")
    private UUID reversesJournalId;

    @PrePersist
    protected void onCreate() {
        if (this.postedAt == null) this.postedAt = Instant.now();
    }
}
