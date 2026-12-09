package com.velopitch.payment.domain;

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
@Table(name = "payment_requests")
public class PaymentRequest extends BaseEntity {

    @Id
    private UUID id;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PaymentPurpose purpose;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "deposit_id")
    private UUID depositId;

    @Column(name = "points_package_id")
    private UUID pointsPackageId;

    @Column(nullable = false)
    private long amount;

    @Column(nullable = false, length = 30)
    private String gateway;

    @Column(name = "gateway_order_code", nullable = false, unique = true, length = 80)
    private String gatewayOrderCode;

    @Column(name = "qr_payload")
    private String qrPayload;

    @Column(name = "checkout_url")
    private String checkoutUrl;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private PaymentRequestStatus status = PaymentRequestStatus.PENDING;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "paid_at")
    private Instant paidAt;
}
