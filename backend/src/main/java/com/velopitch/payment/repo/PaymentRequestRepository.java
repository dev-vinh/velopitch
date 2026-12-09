package com.velopitch.payment.repo;

import com.velopitch.payment.domain.PaymentRequest;
import com.velopitch.payment.domain.PaymentRequestStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PaymentRequestRepository extends JpaRepository<PaymentRequest, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT pr FROM PaymentRequest pr WHERE pr.gatewayOrderCode = :orderCode")
    Optional<PaymentRequest> findByGatewayOrderCodeForUpdate(String orderCode);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT pr FROM PaymentRequest pr WHERE pr.id = :id")
    Optional<PaymentRequest> findByIdForUpdate(UUID id);

    Optional<PaymentRequest> findFirstByDepositIdAndStatusOrderByCreatedAtDesc(UUID depositId, PaymentRequestStatus status);

    List<PaymentRequest> findByMatchIdAndStatus(UUID matchId, PaymentRequestStatus status);

    List<PaymentRequest> findByStatusOrderByCreatedAtDesc(PaymentRequestStatus status);
}
