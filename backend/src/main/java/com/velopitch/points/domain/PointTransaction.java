package com.velopitch.points.domain;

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
@Table(name = "point_transactions")
public class PointTransaction {

    @Id
    private UUID id;

    @Column(name = "owner_user_id", nullable = false)
    private UUID ownerUserId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PointTxType type;

    @Column(nullable = false)
    private int points;

    @Builder.Default
    @Column(name = "from_free", nullable = false)
    private int fromFree = 0;

    @Builder.Default
    @Column(name = "from_paid", nullable = false)
    private int fromPaid = 0;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "payment_request_id")
    private UUID paymentRequestId;

    private String note;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) this.createdAt = Instant.now();
    }
}
