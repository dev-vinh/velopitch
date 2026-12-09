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
import lombok.Builder;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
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

    @Builder
    public record WebhookProcessResult(String result, boolean duplicate) {}

    @Builder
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
        String orderStr = String.valueOf(orderCode);
        String desc = "DIEM " + pkg.getPoints() + " " + orderStr.substring(Math.max(0, orderStr.length() - 6));
        String returnUrl = appProperties.getBaseUrl() + "/chu-san/diem";

        PaymentGateway.CreateQrResult qr = paymentGateway.createQrPayment(PaymentGateway.CreateQrRequest.builder()
                .numericOrderCode(orderCode)
                .amount(pkg.getPrice())
                .description(desc)
                .expiresAt(expiresAt)
                .returnUrl(returnUrl)
                .cancelUrl(returnUrl)
                .build());

        PaymentRequest pr = paymentRequestRepository.save(PaymentRequest.builder()
                .id(UUID.randomUUID())
                .purpose(PaymentPurpose.BUY_POINTS)
                .userId(ownerUserId)
                .pointsPackageId(pkg.getId())
                .amount(pkg.getPrice())
                .gateway(paymentGateway.gatewayName())
                .gatewayOrderCode(qr.gatewayOrderCode())
                .qrPayload(qr.qrPayload())
                .checkoutUrl(qr.checkoutUrl())
                .status(PaymentRequestStatus.PENDING)
                .expiresAt(expiresAt)
                .build());

        return PointPurchaseQrDto.builder()
                .paymentRequestId(pr.getId())
                .packageId(pkg.getId())
                .packageName(pkg.getName())
                .points(pkg.getPoints())
                .amount(pkg.getPrice())
                .gatewayOrderCode(pr.getGatewayOrderCode())
                .qrPayload(pr.getQrPayload())
                .checkoutUrl(pr.getCheckoutUrl())
                .expiresAt(pr.getExpiresAt())
                .build();
    }

    @Transactional
    public WebhookProcessResult handlePayOsWebhook(Map<String, Object> rawBody,
                                                   Map<String, Object> data,
                                                   String signature) {
        String gateway = paymentGateway.gatewayName();
        if (!paymentGateway.verifyWebhookSignature(data, signature)) {
            saveWebhookEvent(gateway, "INVALID_" + UUID.randomUUID(), rawBody, false, "INVALID_SIGNATURE");
            throw new BusinessException(ErrorCode.UNAUTHENTICATED, "Chữ ký webhook PayOS không hợp lệ.");
        }

        String txnId = Optional.ofNullable(data)
                .map(d -> d.get("reference"))
                .map(String::valueOf)
                .orElseGet(() -> "NO_REF_" + UUID.randomUUID());

        if (webhookEventRepository.existsByGatewayAndGatewayTxnId(gateway, txnId)) {
            return WebhookProcessResult.builder().result("DUPLICATE_IGNORED").duplicate(true).build();
        }

        WebhookEvent event = saveWebhookEvent(gateway, txnId, rawBody, true, "PROCESSING");
        String orderCode = Optional.ofNullable(data.get("orderCode")).map(String::valueOf).orElse("");
        long paidAmount = parseLong(data.get("amount"));
        Instant now = Instant.now();

        Optional<PaymentRequest> prOpt = paymentRequestRepository.findByGatewayOrderCodeForUpdate(orderCode);
        if (prOpt.isEmpty()) {
            return finalizeWebhook(event, "ORDER_NOT_FOUND", false, now);
        }

        PaymentRequest pr = prOpt.get();
        if (pr.getStatus() == PaymentRequestStatus.PAID) {
            return finalizeWebhook(event, "ALREADY_PAID", true, now);
        }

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
            return finalizeWebhook(event, "AMOUNT_MISMATCH_SUSPICIOUS", false, now);
        }

        if (pr.getPurpose() == PaymentPurpose.DEPOSIT) {
            boolean matchStillMatched = Optional.ofNullable(pr.getMatchId())
                    .flatMap(matchRepository::findById)
                    .map(Match::getStatus)
                    .map(MatchStatus.MATCHED::equals)
                    .orElse(false);
            boolean expired = pr.getStatus() == PaymentRequestStatus.EXPIRED
                    || pr.getExpiresAt().isBefore(now)
                    || !matchStillMatched;

            pr.setStatus(PaymentRequestStatus.PAID);
            pr.setPaidAt(now);
            paymentRequestRepository.save(pr);

            if (expired) {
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
                return finalizeWebhook(event, "LATE_CREDITED_WALLET", false, now);
            }

            depositService.confirmQrDepositPaid(pr, now);
            return finalizeWebhook(event, "DEPOSIT_CONFIRMED", false, now);
        }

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
        return finalizeWebhook(event, "POINTS_CREDITED", false, now);
    }

    private WebhookProcessResult finalizeWebhook(WebhookEvent event, String result, boolean duplicate, Instant now) {
        event.setResult(result);
        event.setProcessedAt(now);
        webhookEventRepository.save(event);
        return WebhookProcessResult.builder().result(result).duplicate(duplicate).build();
    }

    private WebhookEvent saveWebhookEvent(String gateway,
                                          String txnId,
                                          Map<String, Object> rawBody,
                                          boolean signatureOk,
                                          String result) {
        WebhookEvent ev = WebhookEvent.builder()
                .id(UUID.randomUUID())
                .gateway(gateway)
                .gatewayTxnId(txnId)
                .rawBody(Optional.ofNullable(rawBody).orElseGet(Map::of))
                .signatureOk(signatureOk)
                .result(result)
                .createdAt(Instant.now())
                .build();
        try {
            return webhookEventRepository.saveAndFlush(ev);
        } catch (DataIntegrityViolationException ex) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Webhook trùng lặp.");
        }
    }

    private long parseLong(Object raw) {
        return Optional.ofNullable(raw)
                .map(val -> {
                    if (val instanceof Number n) return n.longValue();
                    try {
                        return Long.parseLong(String.valueOf(val).trim());
                    } catch (NumberFormatException ex) {
                        return 0L;
                    }
                })
                .orElse(0L);
    }
}
