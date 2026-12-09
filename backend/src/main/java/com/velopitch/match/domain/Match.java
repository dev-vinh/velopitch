package com.velopitch.match.domain;

import com.velopitch.common.entity.BaseEntity;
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
@Table(name = "matches")
public class Match extends BaseEntity {

    @Id
    private UUID id;

    @Column(nullable = false, unique = true, length = 12)
    private String code;

    @Column(name = "slot_id", nullable = false)
    private UUID slotId;

    @Column(name = "created_by_user_id", nullable = false)
    private UUID createdByUserId;

    @Enumerated(EnumType.STRING)
    @Column(name = "created_by_type", nullable = false, length = 20)
    private MatchCreatedByType createdByType;

    @Column(name = "team_a_id")
    private UUID teamAId;

    @Column(name = "team_b_id")
    private UUID teamBId;

    @Column(name = "split_a", nullable = false)
    private int splitA;

    @Column(name = "split_b", nullable = false)
    private int splitB;

    @Column(name = "total_price", nullable = false)
    private long totalPrice;

    @Column(name = "deposit_each", nullable = false)
    private long depositEach;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private MatchStatus status = MatchStatus.OPEN;

    @Column(length = 200)
    private String note;

    @Column(name = "pay_deadline_at")
    private Instant payDeadlineAt;

    @Column(name = "open_expires_at", nullable = false)
    private Instant openExpiresAt;

    @Column(name = "cancelled_by_team_id")
    private UUID cancelledByTeamId;

    @Column(name = "cancel_reason")
    private String cancelReason;

    @Builder.Default
    @Column(name = "points_reserved", nullable = false)
    private int pointsReserved = 0;

    @Builder.Default
    @Column(name = "points_charged", nullable = false)
    private boolean pointsCharged = false;

    @Enumerated(EnumType.STRING)
    @Column(name = "owner_report", length = 10)
    private OwnerReportSide ownerReport;

    @Column(name = "owner_reported_at")
    private Instant ownerReportedAt;

    @Version
    private long version;
}
