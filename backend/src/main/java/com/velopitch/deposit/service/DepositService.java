package com.velopitch.deposit.service;

import com.velopitch.common.config.AppProperties;
import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.deposit.domain.Deposit;
import com.velopitch.deposit.domain.DepositStatus;
import com.velopitch.deposit.domain.PaymentMethod;
import com.velopitch.deposit.repo.DepositRepository;
import com.velopitch.deposit.web.DepositDtos;
import com.velopitch.field.domain.Field;
import com.velopitch.field.domain.Pitch;
import com.velopitch.field.repo.FieldRepository;
import com.velopitch.field.repo.PitchRepository;
import com.velopitch.match.domain.Match;
import com.velopitch.match.domain.MatchEvent;
import com.velopitch.match.domain.MatchStatus;
import com.velopitch.match.repo.MatchEventRepository;
import com.velopitch.match.repo.MatchRepository;
import com.velopitch.notification.service.NotificationService;
import com.velopitch.payment.domain.PaymentPurpose;
import com.velopitch.payment.domain.PaymentRequest;
import com.velopitch.payment.domain.PaymentRequestStatus;
import com.velopitch.payment.gateway.PaymentGateway;
import com.velopitch.payment.repo.PaymentRequestRepository;
import com.velopitch.points.service.PointsService;
import com.velopitch.slot.domain.Slot;
import com.velopitch.slot.domain.SlotStatus;
import com.velopitch.slot.repo.SlotRepository;
import com.velopitch.wallet.service.LedgerService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

@Slf4j
@Service
@RequiredArgsConstructor
public class DepositService {

    private final MatchRepository matchRepository;
    private final MatchEventRepository matchEventRepository;
    private final SlotRepository slotRepository;
    private final PitchRepository pitchRepository;
    private final FieldRepository fieldRepository;
    private final DepositRepository depositRepository;
    private final PaymentRequestRepository paymentRequestRepository;
    private final PaymentGateway paymentGateway;
    private final LedgerService ledgerService;
    private final PointsService pointsService;
    private final NotificationService notificationService;
    private final MatchSseService sseService;
    private final AppProperties appProperties;

    @Transactional
    public DepositDtos.QrDepositResponse createOrGetDepositQr(String matchCode, UUID userId) {
        Match match = matchRepository.findByCodeForUpdate(matchCode)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (match.getStatus() != MatchStatus.MATCHED) {
            throw new BusinessException(ErrorCode.MATCH_NOT_OPEN, "Kèo không ở trạng thái chờ thanh toán cọc.");
        }
        Instant now = Instant.now();
        if (match.getPayDeadlineAt() != null && now.isAfter(match.getPayDeadlineAt())) {
            throw new BusinessException(ErrorCode.DEPOSIT_EXPIRED);
        }

        List<Deposit> deposits = depositRepository.findByMatchId(match.getId());
        Deposit myDeposit = deposits.stream()
                .filter(d -> d.getUserId().equals(userId))
                .findFirst()
                .orElseThrow(() -> new BusinessException(ErrorCode.FORBIDDEN, "Bạn không thuộc đội tham gia kèo này."));

        if (myDeposit.getStatus() == DepositStatus.PAID) {
            throw new BusinessException(ErrorCode.DEPOSIT_ALREADY_PAID);
        }

        String side = myDeposit.getTeamId().equals(match.getTeamAId()) ? "A" : "B";
        String transferNote = "KEO " + match.getCode() + " " + side;

        // Reuse existing active PENDING QR payment request if still valid
        var existingOpt = paymentRequestRepository.findFirstByDepositIdAndStatusOrderByCreatedAtDesc(
                myDeposit.getId(), PaymentRequestStatus.PENDING);
        if (existingOpt.isPresent() && existingOpt.get().getExpiresAt().isAfter(now)) {
            PaymentRequest pr = existingOpt.get();
            return new DepositDtos.QrDepositResponse(
                    pr.getId(), match.getCode(), side, pr.getAmount(), transferNote,
                    pr.getGatewayOrderCode(), pr.getQrPayload(), pr.getCheckoutUrl(),
                    pr.getExpiresAt(), now
            );
        }

        Instant expiresAt = match.getPayDeadlineAt() != null ? match.getPayDeadlineAt() : now.plusSeconds(900);
        long numericOrderCode = generateNumericOrderCode();
        String matchUrl = appProperties.getBaseUrl() + "/keo/" + match.getCode() + "/coc";
        PaymentGateway.CreateQrResult qr = paymentGateway.createQrPayment(new PaymentGateway.CreateQrRequest(
                numericOrderCode, myDeposit.getAmount(), transferNote, expiresAt, matchUrl, matchUrl
        ));

        PaymentRequest pr = new PaymentRequest();
        pr.setId(UUID.randomUUID());
        pr.setPurpose(PaymentPurpose.DEPOSIT);
        pr.setUserId(userId);
        pr.setMatchId(match.getId());
        pr.setDepositId(myDeposit.getId());
        pr.setAmount(myDeposit.getAmount());
        pr.setGateway(paymentGateway.gatewayName());
        pr.setGatewayOrderCode(qr.gatewayOrderCode());
        pr.setQrPayload(qr.qrPayload());
        pr.setCheckoutUrl(qr.checkoutUrl());
        pr.setStatus(PaymentRequestStatus.PENDING);
        pr.setExpiresAt(expiresAt);
        paymentRequestRepository.save(pr);

        myDeposit.setPaymentRequestId(pr.getId());
        depositRepository.save(myDeposit);

        return new DepositDtos.QrDepositResponse(
                pr.getId(), match.getCode(), side, pr.getAmount(), transferNote,
                pr.getGatewayOrderCode(), pr.getQrPayload(), pr.getCheckoutUrl(),
                pr.getExpiresAt(), now
        );
    }

    @Transactional
    public Match payDepositWithWallet(String matchCode, UUID userId) {
        Match match = matchRepository.findByCodeForUpdate(matchCode)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (match.getStatus() != MatchStatus.MATCHED) {
            throw new BusinessException(ErrorCode.MATCH_NOT_OPEN, "Kèo không còn ở trạng thái chờ cọc.");
        }
        Instant now = Instant.now();
        if (match.getPayDeadlineAt() != null && now.isAfter(match.getPayDeadlineAt())) {
            throw new BusinessException(ErrorCode.DEPOSIT_EXPIRED);
        }

        List<Deposit> deposits = depositRepository.findByMatchId(match.getId());
        Deposit myDeposit = deposits.stream()
                .filter(d -> d.getUserId().equals(userId))
                .findFirst()
                .orElseThrow(() -> new BusinessException(ErrorCode.FORBIDDEN, "Bạn không thuộc đội tham gia kèo này."));

        Deposit lockedDep = depositRepository.findByIdForUpdate(myDeposit.getId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (lockedDep.getStatus() == DepositStatus.PAID) {
            throw new BusinessException(ErrorCode.DEPOSIT_ALREADY_PAID);
        }

        // Atomically debit wallet and credit ESCROW_MATCH_{code}
        ledgerService.debitWallet(
                userId,
                lockedDep.getAmount(),
                "DEPOSIT_PAID_WALLET",
                match.getId(),
                "DEPOSIT",
                lockedDep.getId(),
                ledgerService.escrowAccount(match.getId(), match.getCode()),
                "Thanh toán cọc 15% bằng ví VeloPitch cho kèo " + match.getCode()
        );

        lockedDep.setStatus(DepositStatus.PAID);
        lockedDep.setPaidAt(now);
        lockedDep.setMethod(PaymentMethod.WALLET);
        depositRepository.save(lockedDep);

        afterDepositPaid(match, lockedDep, now);
        return match;
    }

    /**
     * Called by PaymentService when PayOS webhook confirms a valid, on-time DEPOSIT payment.
     */
    @Transactional
    public void confirmQrDepositPaid(PaymentRequest pr, Instant paidAt) {
        Match match = matchRepository.findByIdForUpdate(pr.getMatchId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        Deposit lockedDep = depositRepository.findByIdForUpdate(pr.getDepositId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));

        if (lockedDep.getStatus() == DepositStatus.PAID) {
            // Deposit already paid via wallet or earlier QR -> credit redundant QR cash to user's wallet!
            ledgerService.creditWallet(
                    pr.getUserId(),
                    pr.getAmount(),
                    "DUPLICATE_DEPOSIT_REFUND",
                    match.getId(),
                    "PAYMENT_REQUEST",
                    pr.getId(),
                    ledgerService.platformCashAccount(),
                    "Hoàn tiền về ví do khoản cọc kèo " + match.getCode() + " đã được thanh toán trước đó"
            );
            return;
        }

        // Record DR PLATFORM_CASH / CR ESCROW_MATCH_{code}
        ledgerService.postJournal(
                "DEPOSIT_RECEIVED_QR",
                match.getId(),
                "PAYMENT_REQUEST",
                pr.getId(),
                "Nhận tiền cọc 15% qua VietQR cho kèo " + match.getCode(),
                List.of(
                        LedgerService.LineSpec.debit(ledgerService.platformCashAccount(), pr.getAmount()),
                        LedgerService.LineSpec.credit(ledgerService.escrowAccount(match.getId(), match.getCode()), pr.getAmount())
                )
        );

        lockedDep.setStatus(DepositStatus.PAID);
        lockedDep.setPaidAt(paidAt);
        lockedDep.setMethod(PaymentMethod.QR);
        lockedDep.setPaymentRequestId(pr.getId());
        depositRepository.save(lockedDep);

        afterDepositPaid(match, lockedDep, paidAt);
    }

    private void afterDepositPaid(Match match, Deposit paidDeposit, Instant now) {
        String side = paidDeposit.getTeamId().equals(match.getTeamAId()) ? "A" : "B";
        recordMatchEvent(match.getId(), "DEPOSIT_PAID", paidDeposit.getUserId(),
                Map.of("side", side, "amount", paidDeposit.getAmount(), "method", paidDeposit.getMethod().name()));

        List<Deposit> allDeposits = depositRepository.findByMatchId(match.getId());
        boolean allPaid = allDeposits.size() >= 2
                && allDeposits.stream().allMatch(d -> d.getStatus() == DepositStatus.PAID);

        if (allPaid) {
            match.setStatus(MatchStatus.CONFIRMED);

            Slot slot = slotRepository.findByIdForUpdate(match.getSlotId())
                    .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
            slot.setStatus(SlotStatus.CONFIRMED);
            slotRepository.save(slot);

            // Reserve 10 owner points when CONFIRMED (if not already reserved on owner-created match)
            UUID ownerUserId = resolveOwnerUserId(slot);
            if (match.getPointsReserved() == 0 && ownerUserId != null) {
                PointsService.ReserveOutcome outcome = pointsService.reservePointsForMatch(
                        ownerUserId, match.getId(), match.getCode());
                match.setPointsReserved(outcome.pointsReserved());
            }

            matchRepository.save(match);
            recordMatchEvent(match.getId(), "CONFIRMED", null, Map.of("pointsReserved", match.getPointsReserved()));

            for (Deposit d : allDeposits) {
                notificationService.send(
                        d.getUserId(),
                        "MATCH_CONFIRMED",
                        "Chốt kèo thành công mã " + match.getCode(),
                        "Cả hai đội đã hoàn tất cọc 15%. Số điện thoại đội trưởng đối thủ đã được mở khóa.",
                        "/keo/" + match.getCode()
                );
            }
            if (ownerUserId != null) {
                notificationService.send(
                        ownerUserId,
                        "MATCH_CONFIRMED",
                        "Booking mới đã chốt kèo #" + match.getCode(),
                        "Hai đội đã cọc đủ 15% mỗi bên. Điểm tạm giữ: " + match.getPointsReserved() + " điểm.",
                        "/chu-san/keo"
                );
            }

            sseService.publish(match.getCode(), "match_confirmed", Map.of(
                    "matchCode", match.getCode(),
                    "status", MatchStatus.CONFIRMED.name(),
                    "paidSide", side,
                    "at", now.toString()
            ));
        } else {
            // Notify opponent that this team has paid and is waiting for them
            allDeposits.stream()
                    .filter(d -> !d.getId().equals(paidDeposit.getId()))
                    .forEach(opp -> notificationService.send(
                            opp.getUserId(),
                            "DEPOSIT_REMINDER",
                            "Đối thủ đã thanh toán cọc kèo " + match.getCode(),
                            "Hãy hoàn tất cọc 15% trước khi hết cửa sổ 15 phút để chốt kèo ngay.",
                            "/keo/" + match.getCode() + "/coc"
                    ));

            sseService.publish(match.getCode(), "deposit_paid", Map.of(
                    "matchCode", match.getCode(),
                    "status", MatchStatus.MATCHED.name(),
                    "paidSide", side,
                    "at", now.toString()
            ));
        }
    }

    /**
     * Executed every 30s by ExpireMatchPaymentJob:
     * Expires MATCHED matches whose 15-minute payDeadlineAt has passed,
     * refunds any PAID deposit 100% back to the payer's wallet, and frees the slot.
     */
    @Transactional
    public int expireOverdueMatchPayments(Instant now) {
        List<Match> overdue = matchRepository.findByStatusAndPayDeadlineAtBefore(MatchStatus.MATCHED, now);
        int expiredCount = 0;
        for (Match candidate : overdue) {
            Match match = matchRepository.findByIdForUpdate(candidate.getId()).orElse(null);
            if (match == null || match.getStatus() != MatchStatus.MATCHED) continue;
            if (match.getPayDeadlineAt() == null || !match.getPayDeadlineAt().isBefore(now)) continue;

            List<Deposit> deposits = depositRepository.findByMatchId(match.getId());
            for (Deposit dep : deposits) {
                Deposit lockedDep = depositRepository.findByIdForUpdate(dep.getId()).orElse(dep);
                if (lockedDep.getStatus() == DepositStatus.PAID) {
                    ledgerService.creditWallet(
                            lockedDep.getUserId(),
                            lockedDep.getAmount(),
                            "DEPOSIT_REFUND",
                            match.getId(),
                            "DEPOSIT",
                            lockedDep.getId(),
                            ledgerService.escrowAccount(match.getId(), match.getCode()),
                            "Hoàn 100% tiền cọc tự động do quá hạn 15 phút (kèo " + match.getCode() + ")"
                    );
                    lockedDep.setStatus(DepositStatus.REFUNDED);
                    depositRepository.save(lockedDep);
                    notificationService.send(
                            lockedDep.getUserId(),
                            "WALLET_CREDIT",
                            "Hoàn tiền cọc kèo " + match.getCode(),
                            "Quá 15 phút chưa đủ 2 đội cọc. Tiền cọc đã tự động hoàn 100% về Ví VeloPitch.",
                            "/vi"
                    );
                } else if (lockedDep.getStatus() == DepositStatus.WAITING) {
                    lockedDep.setStatus(DepositStatus.EXPIRED);
                    depositRepository.save(lockedDep);
                }
            }

            // Expire pending QR payment requests
            List<PaymentRequest> pendingReqs = paymentRequestRepository.findByMatchIdAndStatus(
                    match.getId(), PaymentRequestStatus.PENDING);
            for (PaymentRequest pr : pendingReqs) {
                pr.setStatus(PaymentRequestStatus.EXPIRED);
                paymentRequestRepository.save(pr);
            }

            // Free slot back to OPEN and release any owner reserved points
            Slot slot = slotRepository.findByIdForUpdate(match.getSlotId()).orElse(null);
            if (slot != null) {
                if (match.getPointsReserved() > 0) {
                    UUID ownerUserId = resolveOwnerUserId(slot);
                    if (ownerUserId != null) {
                        pointsService.releaseReservedPoints(ownerUserId, match.getId(), match.getCode(), match.getPointsReserved());
                    }
                    match.setPointsReserved(0);
                }
                slot.setStatus(SlotStatus.OPEN);
                slot.setMatchId(null);
                slotRepository.save(slot);
            }

            match.setStatus(MatchStatus.EXPIRED);
            matchRepository.save(match);
            recordMatchEvent(match.getId(), "EXPIRED_PAYMENT", null, Map.of("expiredAt", now.toString()));

            sseService.publish(match.getCode(), "match_expired", Map.of(
                    "matchCode", match.getCode(),
                    "status", MatchStatus.EXPIRED.name(),
                    "at", now.toString()
            ));
            expiredCount++;
        }
        return expiredCount;
    }

    private UUID resolveOwnerUserId(Slot slot) {
        Pitch pitch = pitchRepository.findById(slot.getPitchId()).orElse(null);
        if (pitch == null) return null;
        Field field = fieldRepository.findById(pitch.getFieldId()).orElse(null);
        return field != null ? field.getOwnerUserId() : null;
    }

    private void recordMatchEvent(UUID matchId, String type, UUID actorId, Map<String, Object> payload) {
        MatchEvent ev = new MatchEvent();
        ev.setId(UUID.randomUUID());
        ev.setMatchId(matchId);
        ev.setType(type);
        ev.setActorUserId(actorId);
        ev.setPayload(payload);
        ev.setAt(Instant.now());
        matchEventRepository.save(ev);
    }

    public static long generateNumericOrderCode() {
        // PayOS requires positive integer <= 9007199254740991
        long epochPart = (Instant.now().toEpochMilli() % 1_000_000_000L) * 1000L;
        return epochPart + ThreadLocalRandom.current().nextInt(100, 999);
    }
}
