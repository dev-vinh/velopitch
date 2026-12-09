package com.velopitch.payment.service;

import com.velopitch.common.config.AppProperties;
import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.deposit.service.DepositService;
import com.velopitch.match.domain.Match;
import com.velopitch.match.domain.MatchStatus;
import com.velopitch.match.repo.MatchRepository;
import com.velopitch.notification.service.NotificationService;
import com.velopitch.payment.domain.PaymentPurpose;
import com.velopitch.payment.domain.PaymentRequest;
import com.velopitch.payment.domain.PaymentRequestStatus;
import com.velopitch.payment.domain.WebhookEvent;
import com.velopitch.payment.gateway.PaymentGateway;
import com.velopitch.payment.repo.PaymentRequestRepository;
import com.velopitch.payment.repo.WebhookEventRepository;
import com.velopitch.points.domain.PointPackage;
import com.velopitch.points.repo.PointPackageRepository;
import com.velopitch.points.service.PointsService;
import com.velopitch.wallet.service.LedgerService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService {

    private final PaymentRequestRepository paymentRequestRepository;
    private final WebhookEventRepository webhookEventRepository;
    private final PaymentGateway paymentGateway;
    private final DepositService depositService;
    private final PointsService pointsService;
    private final PointPackageRepository pointPackageRepository;
    private final MatchRepository matchRepository;
    private final LedgerService ledgerService;
    private final NotificationService notificationService;
    private final AppProperties appProperties;

    public record WebhookProcessResult(String result, boolean duplicate) {}

    public record PointPurchaseQrDto(
            UUID paymentRequestId,
            UUID packageId,
            String packageName,
            int points,
            long amount,
            String gatewayOrderCode,
            String qrPayload,
            String checkoutUrl,
            Instant expiresAt
    ) {}

    @Transactional
    public PointPurchaseQrDto createPointPackageQr(UUID ownerUserId, UUID packageId) {
        PointPackage pkg = pointPackageRepository.findById(packageId)
                .filter(PointPackage::isActive)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Gói điểm không tồn tại."));

        Instant expiresAt = Instant.now().plusSeconds(900);
        long orderCode = DepositService.generateNumericOrderCode();
        String desc = "DIEM " + pkg.getPoints() + " " + String.valueOf(orderCode).substring(Math.max(0, String.valueOf(orderCode).length() - 6));
        String returnUrl = appProperties.getBaseUrl() + "/chu-san/diem";

        PaymentGateway.CreateQrResult qr = paymentGateway.createQrPayment(
                new PaymentGateway.CreateQrRequest(orderCode, pkg.getPrice(), desc, expiresAt, returnUrl, returnUrl));

        PaymentRequest pr = new PaymentRequest();
        pr.setId(UUID.randomUUID());
        pr.setPurpose(PaymentPurpose.BUY_POINTS);
        pr.setUserId(ownerUserId);
        pr.setPointsPackageId(pkg.getId());
        pr.setAmount(pkg.getPrice());
        pr.setGateway(paymentGateway.gatewayName());
        pr.setGatewayOrderCode(qr.gatewayOrderCode());
        pr.setQrPayload(qr.qrPayload());
        pr.setCheckoutUrl(qr.checkoutUrl());
        pr.setStatus(PaymentRequestStatus.PENDING);
        pr.setExpiresAt(expiresAt);
        paymentRequestRepository.save(pr);

        return new PointPurchaseQrDto(
                pr.getId(), pkg.getId(), pkg.getName(), pkg.getPoints(),
                pkg.getPrice(), pr.getGatewayOrderCode(), pr.getQrPayload(),
                pr.getCheckoutUrl(), pr.getExpiresAt()
        );
    }

    /**
     * Idempotent PayOS webhook processor:
     * 1. Verifies HMAC-SHA256 signature.
     * 2. Deduplicates via webhook_events unique (gateway, gateway_txn_id).
     * 3. Detects amount mismatch -> SUSPICIOUS + suspense journal.
     * 4. Detects late payment after 15-min window -> credits payer wallet so funds are never lost.
     * 5. Routes valid DEPOSIT -> DepositService and valid BUY_POINTS -> PointsService.
     */
    @Transactional
    public WebhookProcessResult handlePayOsWebhook(Map<String, Object> rawBody,
                                                   Map<String, Object> data,
                                                   String signature) {
        String gateway = paymentGateway.gatewayName();
        boolean sigOk = paymentGateway.verifyWebhookSignature(data, signature);

        String txnId = data != null && data.get("reference") != null
                ? String.valueOf(data.get("reference"))
                : "NO_REF_" + UUID.randomUUID();

        if (!sigOk) {
            saveWebhookEvent(gateway, "INVALID_" + UUID.randomUUID(), rawBody, false, "INVALID_SIGNATURE");
            throw new BusinessException(ErrorCode.UNAUTHENTICATED, "Chữ ký webhook PayOS không hợp lệ.");
        }

        // Idempotency check
        if (webhookEventRepository.existsByGatewayAndGatewayTxnId(gateway, txnId)) {
            return new WebhookProcessResult("DUPLICATE_IGNORED", true);
        }

        WebhookEvent event = saveWebhookEvent(gateway, txnId, rawBody, true, "PROCESSING");

        String orderCode = data.get("orderCode") != null ? String.valueOf(data.get("orderCode")) : "";
        long paidAmount = parseLong(data.get("amount"));
        Instant now = Instant.now();

        PaymentRequest pr = paymentRequestRepository.findByGatewayOrderCodeForUpdate(orderCode).orElse(null);
        if (pr == null) {
            event.setResult("ORDER_NOT_FOUND");
            event.setProcessedAt(now);
            webhookEventRepository.save(event);
            return new WebhookProcessResult("ORDER_NOT_FOUND", false);
        }

        if (pr.getStatus() == PaymentRequestStatus.PAID) {
            event.setResult("ALREADY_PAID");
            event.setProcessedAt(now);
            webhookEventRepository.save(event);
            return new WebhookProcessResult("ALREADY_PAID", true);
        }

        // Amount mismatch -> mark SUSPICIOUS and hold in SUSPENSE_SUSPICIOUS for Admin review
        if (paidAmount != pr.getAmount()) {
            pr.setStatus(PaymentRequestStatus.SUSPICIOUS);
            paymentRequestRepository.save(pr);

            if (paidAmount > 0) {
                ledgerService.postJournal(
                        "SUSPICIOUS_PAYMENT",
                        pr.getMatchId(),
                        "PAYMENT_REQUEST",
                        pr.getId(),
                        "Giao dịch nghi vấn lệch tiền: yêu cầu " + pr.getAmount() + "đ, thực nhận " + paidAmount + "đ",
                        List.of(
                                LedgerService.LineSpec.debit(ledgerService.platformCashAccount(), paidAmount),
                                LedgerService.LineSpec.credit(ledgerService.suspiciousSuspenseAccount(), paidAmount)
                        )
                );
            }

            event.setResult("AMOUNT_MISMATCH_SUSPICIOUS");
            event.setProcessedAt(now);
            webhookEventRepository.save(event);
            return new WebhookProcessResult("AMOUNT_MISMATCH_SUSPICIOUS", false);
        }

        // Check if deposit arrived AFTER 15-minute expiration or match is no longer MATCHED
        if (pr.getPurpose() == PaymentPurpose.DEPOSIT) {
            Match match = pr.getMatchId() != null ? matchRepository.findById(pr.getMatchId()).orElse(null) : null;
            boolean expired = pr.getStatus() == PaymentRequestStatus.EXPIRED
                    || pr.getExpiresAt().isBefore(now)
                    || match == null
                    || match.getStatus() != MatchStatus.MATCHED;

            if (expired) {
                pr.setStatus(PaymentRequestStatus.PAID);
                pr.setPaidAt(now);
                paymentRequestRepository.save(pr);

                // Credit directly to user's wallet so player never loses late payment
                ledgerService.creditWallet(
                        pr.getUserId(),
                        paidAmount,
                        "LATE_PAYMENT_WALLET",
                        pr.getMatchId(),
                        "PAYMENT_REQUEST",
                        pr.getId(),
                        ledgerService.platformCashAccount(),
                        "Tiền chuyển khoản đến trễ sau hạn 15 phút – đã tự động cộng vào Ví VeloPitch"
                );
                notificationService.send(
                        pr.getUserId(),
                        "WALLET_CREDIT",
                        "Tiền cọc đến trễ đã cộng vào Ví",
                        "Giao dịch đến sau khi hết hạn 15 phút, hệ thống đã cộng đủ " + paidAmount + "đ vào Ví VeloPitch của bạn.",
                        "/vi"
                );

                event.setResult("LATE_CREDITED_WALLET");
                event.setProcessedAt(now);
                webhookEventRepository.save(event);
                return new WebhookProcessResult("LATE_CREDITED_WALLET", false);
            }

            pr.setStatus(PaymentRequestStatus.PAID);
            pr.setPaidAt(now);
            paymentRequestRepository.save(pr);
            depositService.confirmQrDepositPaid(pr, now);

            event.setResult("DEPOSIT_CONFIRMED");
            event.setProcessedAt(now);
            webhookEventRepository.save(event);
            return new WebhookProcessResult("DEPOSIT_CONFIRMED", false);
        }

        // BUY_POINTS flow
        pr.setStatus(PaymentRequestStatus.PAID);
        pr.setPaidAt(now);
        paymentRequestRepository.save(pr);
        pointsService.creditPurchasedPoints(pr.getUserId(), pr.getPointsPackageId(), pr.getId(), paidAmount);

        notificationService.send(
                pr.getUserId(),
                "POINTS_PURCHASED",
                "Nạp gói điểm thành công!",
                "Gói điểm đã được cộng vào tài khoản Chủ sân của bạn.",
                "/chu-san/diem"
        );

        event.setResult("POINTS_CREDITED");
        event.setProcessedAt(now);
        webhookEventRepository.save(event);
        return new WebhookProcessResult("POINTS_CREDITED", false);
    }

    private WebhookEvent saveWebhookEvent(String gateway,
                                          String txnId,
                                          Map<String, Object> rawBody,
                                          boolean signatureOk,
                                          String result) {
        WebhookEvent ev = new WebhookEvent();
        ev.setId(UUID.randomUUID());
        ev.setGateway(gateway);
        ev.setGatewayTxnId(txnId);
        ev.setRawBody(rawBody != null ? rawBody : Map.of());
        ev.setSignatureOk(signatureOk);
        ev.setResult(result);
        ev.setCreatedAt(Instant.now());
        try {
            return webhookEventRepository.saveAndFlush(ev);
        } catch (DataIntegrityViolationException ex) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Webhook trùng lặp.");
        }
    }

    private long parseLong(Object raw) {
        if (raw == null) return 0L;
        if (raw instanceof Number n) return n.longValue();
        try {
            return Long.parseLong(String.valueOf(raw).trim());
        } catch (NumberFormatException ex) {
            return 0L;
        }
    }
}
