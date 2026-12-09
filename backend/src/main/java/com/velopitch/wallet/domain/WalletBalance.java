package com.velopitch.wallet.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "wallet_balances")
public class WalletBalance {

    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(nullable = false)
    private long balance = 0;

    @Version
    private long version;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    @PreUpdate
    protected void onTouch() {
        this.updatedAt = Instant.now();
    }
}
