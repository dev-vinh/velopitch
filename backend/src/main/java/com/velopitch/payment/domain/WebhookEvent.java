package com.velopitch.payment.domain;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "webhook_events")
public class WebhookEvent {

    @Id
    private UUID id;

    @Column(nullable = false, length = 30)
    private String gateway;

    @Column(name = "gateway_txn_id", nullable = false, length = 120)
    private String gatewayTxnId;

    @Builder.Default
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "raw_body", nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> rawBody = new HashMap<>();

    @Column(name = "signature_ok", nullable = false)
    private boolean signatureOk;

    @Column(name = "processed_at")
    private Instant processedAt;

    @Column(length = 50)
    private String result;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) this.createdAt = Instant.now();
    }
}
