package com.velopitch.settlement.domain;

import com.velopitch.common.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.*;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "settlements")
public class Settlement extends BaseEntity {

    @Id
    private UUID id;

    @Column(name = "owner_user_id", nullable = false)
    private UUID ownerUserId;

    @Column(name = "period_start", nullable = false)
    private LocalDate periodStart;

    @Column(name = "period_end", nullable = false)
    private LocalDate periodEnd;

    @Builder.Default
    @Column(name = "total_amount", nullable = false)
    private long totalAmount = 0;

    @Builder.Default
    @Column(nullable = false, length = 20)
    private String status = "DRAFT";

    @Column(name = "paid_at")
    private Instant paidAt;

    @Column(columnDefinition = "text")
    private String note;
}
