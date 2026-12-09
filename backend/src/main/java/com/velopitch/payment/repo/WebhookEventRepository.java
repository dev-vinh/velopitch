package com.velopitch.payment.repo;

import com.velopitch.payment.domain.WebhookEvent;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;
import java.util.UUID;

public interface WebhookEventRepository extends JpaRepository<WebhookEvent, UUID> {
    boolean existsByGatewayAndGatewayTxnId(String gateway, String gatewayTxnId);
    Optional<WebhookEvent> findByGatewayAndGatewayTxnId(String gateway, String gatewayTxnId);
}
