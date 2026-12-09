package com.velopitch.points.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "point_accounts")
public class PointAccount {

    @Id
    @Column(name = "owner_user_id")
    private UUID ownerUserId;

    @Column(name = "free_points", nullable = false)
    private int freePoints = 0;

    @Column(name = "paid_points", nullable = false)
    private int paidPoints = 0;

    @Column(name = "reserved_points", nullable = false)
    private int reservedPoints = 0;

    @Column(name = "free_reset_month", nullable = false)
    private LocalDate freeResetMonth;

    @Version
    private long version;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public int getAvailablePoints() {
        return freePoints + paidPoints;
    }

    @PrePersist
    @PreUpdate
    protected void onTouch() {
        this.updatedAt = Instant.now();
    }
}
