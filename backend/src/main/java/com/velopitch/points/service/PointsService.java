package com.velopitch.points.service;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.common.service.SystemSettingService;
import com.velopitch.points.domain.*;
import com.velopitch.points.repo.PointAccountRepository;
import com.velopitch.points.repo.PointPackageRepository;
import com.velopitch.points.repo.PointTransactionRepository;
import com.velopitch.slot.service.SlotService;
import com.velopitch.wallet.service.LedgerService;
import lombok.Builder;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PointsService {

    private final PointAccountRepository accountRepository;
    private final PointPackageRepository packageRepository;
    private final PointTransactionRepository txRepository;
    private final SystemSettingService settingService;
    private final LedgerService ledgerService;
    private final JdbcTemplate jdbcTemplate;

    @Builder
    public record ReserveOutcome(int pointsReserved, int fromFree, int fromPaid) {}

    public LocalDate currentMonthStartVn() {
        return LocalDate.now(SlotService.VN_ZONE).withDayOfMonth(1);
    }

    public int pointsPerMatch() {
        return settingService.getInt("points.per_match", 10);
    }

    public int freeMonthlyPoints() {
        return settingService.getInt("points.free_monthly", 100);
    }

    /**
     * Ensures owner has an initialized point account and applies monthly free points grant if month rolled over.
     */
    @Transactional
    public PointAccount getOrInitAccountForUpdate(UUID ownerUserId) {
        LocalDate monthStart = currentMonthStartVn();
        boolean existed = accountRepository.existsById(ownerUserId);
        if (!existed) {
            jdbcTemplate.update("""
                    INSERT INTO point_accounts (owner_user_id, free_points, paid_points, reserved_points, free_reset_month, version, updated_at)
                    VALUES (?, 0, 0, 0, ?, 0, ?)
                    ON CONFLICT (owner_user_id) DO NOTHING
                    """, ownerUserId, Date.valueOf(monthStart.minusMonths(1)), Timestamp.from(Instant.now()));
        }

        PointAccount acc = accountRepository.findByOwnerUserIdForUpdate(ownerUserId)
                .orElseThrow(() -> new IllegalStateException("Point account missing for owner " + ownerUserId));

        if (acc.getFreeResetMonth().isBefore(monthStart)) {
            int grant = freeMonthlyPoints();
            acc.setFreePoints(grant);
            acc.setFreeResetMonth(monthStart);
            accountRepository.save(acc);
            recordTx(ownerUserId, PointTxType.MONTHLY_GRANT, grant, grant, 0, null, null,
                    "Cấp " + grant + " điểm miễn phí tháng " + monthStart.getMonthValue() + "/" + monthStart.getYear());
        }
        return acc;
    }

    @Transactional
    public void grantMonthlyFreePointsForOwner(UUID ownerUserId) {
        getOrInitAccountForUpdate(ownerUserId);
    }

    @Transactional
    public void ensureEnoughPointsForMatch(UUID ownerUserId) {
        PointAccount acc = getOrInitAccountForUpdate(ownerUserId);
        int required = pointsPerMatch();
        if (acc.getAvailablePoints() < required) {
            throw new BusinessException(
                    ErrorCode.INSUFFICIENT_POINTS,
                    "Điểm khả dụng của chủ sân (" + acc.getAvailablePoints() + ") không đủ " + required + " điểm."
            );
        }
    }

    /**
     * Reserves points (free points first, then paid points) for a confirmed match or owner-posted match.
     */
    @Transactional
    public ReserveOutcome reservePointsForMatch(UUID ownerUserId, UUID matchId, String matchCode) {
        PointAccount acc = getOrInitAccountForUpdate(ownerUserId);
        int required = pointsPerMatch();
        if (acc.getAvailablePoints() < required) {
            throw new BusinessException(ErrorCode.INSUFFICIENT_POINTS);
        }
        int fromFree = Math.min(acc.getFreePoints(), required);
        int fromPaid = required - fromFree;
        acc.setFreePoints(acc.getFreePoints() - fromFree);
        acc.setPaidPoints(acc.getPaidPoints() - fromPaid);
        acc.setReservedPoints(acc.getReservedPoints() + required);
        accountRepository.save(acc);

        recordTx(ownerUserId, PointTxType.RESERVE, -required, -fromFree, -fromPaid, matchId, null,
                "Tạm giữ " + required + " điểm cho kèo " + matchCode);
        return ReserveOutcome.builder()
                .pointsReserved(required)
                .fromFree(fromFree)
                .fromPaid(fromPaid)
                .build();
    }

    /**
     * Releases previously reserved points when a match is cancelled/expired/no-show before completing.
     */
    @Transactional
    public void releaseReservedPoints(UUID ownerUserId, UUID matchId, String matchCode, int pointsReserved) {
        if (pointsReserved <= 0) return;
        PointAccount acc = getOrInitAccountForUpdate(ownerUserId);
        int toRelease = Math.min(acc.getReservedPoints(), pointsReserved);
        if (toRelease <= 0) return;

        // Restore proportionally according to original RESERVE tx (free vs paid)
        var reserveTx = txRepository.findFirstByMatchIdAndTypeOrderByCreatedAtDesc(matchId, PointTxType.RESERVE);
        int backPaid = reserveTx.map(tx -> Math.min(toRelease, Math.abs(tx.getFromPaid()))).orElse(0);
        int backFree = toRelease - backPaid;

        acc.setReservedPoints(acc.getReservedPoints() - toRelease);
        acc.setFreePoints(acc.getFreePoints() + backFree);
        acc.setPaidPoints(acc.getPaidPoints() + backPaid);
        accountRepository.save(acc);

        recordTx(ownerUserId, PointTxType.RELEASE, toRelease, backFree, backPaid, matchId, null,
                "Hoàn lại " + toRelease + " điểm tạm giữ từ kèo " + matchCode);
    }

    /**
     * Finalizes reserved points deduction when match reaches COMPLETED.
     */
    @Transactional
    public void chargeReservedPoints(UUID ownerUserId, UUID matchId, String matchCode, int pointsReserved) {
        if (pointsReserved <= 0) return;
        PointAccount acc = getOrInitAccountForUpdate(ownerUserId);
        int toCharge = Math.min(acc.getReservedPoints(), pointsReserved);
        acc.setReservedPoints(acc.getReservedPoints() - toCharge);
        accountRepository.save(acc);

        recordTx(ownerUserId, PointTxType.CHARGE, -toCharge, 0, 0, matchId, null,
                "Trừ " + toCharge + " điểm khi trận " + matchCode + " hoàn thành");
    }

    /**
     * Called by PaymentService when BUY_POINTS PayOS webhook confirms payment.
     */
    @Transactional
    public void creditPurchasedPoints(UUID ownerUserId,
                                      UUID packageId,
                                      UUID paymentRequestId,
                                      long paidAmount) {
        PointPackage pkg = packageRepository.findById(packageId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Không tìm thấy gói điểm."));
        PointAccount acc = getOrInitAccountForUpdate(ownerUserId);
        acc.setPaidPoints(acc.getPaidPoints() + pkg.getPoints());
        accountRepository.save(acc);

        recordTx(ownerUserId, PointTxType.PURCHASE, pkg.getPoints(), 0, pkg.getPoints(),
                null, paymentRequestId, "Mua " + pkg.getName() + " qua VietQR");

        // Record double-entry ledger revenue: DR PLATFORM_CASH / CR REVENUE_POINTS
        ledgerService.postJournal(
                "POINTS_PURCHASE",
                null,
                "PAYMENT_REQUEST",
                paymentRequestId,
                "Chủ sân mua " + pkg.getName(),
                List.of(
                        LedgerService.LineSpec.debit(ledgerService.platformCashAccount(), paidAmount),
                        LedgerService.LineSpec.credit(ledgerService.revenuePointsAccount(), paidAmount)
                )
        );
    }

    private void recordTx(UUID ownerUserId,
                          PointTxType type,
                          int points,
                          int fromFree,
                          int fromPaid,
                          UUID matchId,
                          UUID paymentRequestId,
                          String note) {
        txRepository.save(PointTransaction.builder()
                .id(UUID.randomUUID())
                .ownerUserId(ownerUserId)
                .type(type)
                .points(points)
                .fromFree(fromFree)
                .fromPaid(fromPaid)
                .matchId(matchId)
                .paymentRequestId(paymentRequestId)
                .note(note)
                .createdAt(Instant.now())
                .build());
    }
}
