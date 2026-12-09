package com.velopitch.admin.web;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.common.service.AuditLogService;
import com.velopitch.identity.domain.User;
import com.velopitch.identity.repo.UserRepository;
import com.velopitch.match.domain.Match;
import com.velopitch.match.repo.MatchRepository;
import com.velopitch.notification.service.NotificationService;
import com.velopitch.payment.domain.PaymentPurpose;
import com.velopitch.payment.domain.PaymentRequest;
import com.velopitch.payment.domain.PaymentRequestStatus;
import com.velopitch.payment.repo.PaymentRequestRepository;
import com.velopitch.points.service.PointsService;
import com.velopitch.wallet.domain.LedgerAccount;
import com.velopitch.wallet.domain.LedgerJournal;
import com.velopitch.wallet.domain.WithdrawalRequest;
import com.velopitch.wallet.domain.WithdrawalStatus;
import com.velopitch.wallet.repo.LedgerAccountRepository;
import com.velopitch.wallet.repo.LedgerJournalRepository;
import com.velopitch.wallet.repo.LedgerLineRepository;
import com.velopitch.wallet.repo.WithdrawalRequestRepository;
import com.velopitch.wallet.service.LedgerService;
import com.velopitch.wallet.service.WalletService;
import com.velopitch.wallet.web.WalletDtos;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminFinanceController {

    private final LedgerJournalRepository journalRepository;
    private final LedgerLineRepository lineRepository;
    private final LedgerAccountRepository accountRepository;
    private final WithdrawalRequestRepository withdrawalRepository;
    private final PaymentRequestRepository paymentRequestRepository;
    private final MatchRepository matchRepository;
    private final UserRepository userRepository;
    private final LedgerService ledgerService;
    private final WalletService walletService;
    private final PointsService pointsService;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    public record HandleWithdrawalRequest(String note) {}
    public record ResolveSuspiciousRequest(PaymentRequestStatus status, Long creditAmount, String note) {}

    public record LedgerLineDto(UUID id, String accountCode, String accountType, long debit, long credit) {}
    public record LedgerJournalDto(UUID id, String kind, String matchCode, String description, Instant postedAt, List<LedgerLineDto> lines) {}

    public record SuspiciousPaymentDto(
            UUID id,
            String purpose,
            String userName,
            String userEmail,
            String matchCode,
            long expectedAmount,
            long receivedAmount,
            String gateway,
            String gatewayOrderCode,
            String transferNote,
            String status,
            String reason,
            Instant createdAt
    ) {}

    // ---- Double-Entry Ledger ----

    @GetMapping("/ledger/journals")
    @Transactional(readOnly = true)
    public List<LedgerJournalDto> listLedgerJournals() {
        List<LedgerJournal> journals = journalRepository.findTop100ByOrderByPostedAtDesc();
        return journals.stream().map(j -> {
            String matchCode = j.getMatchId() != null
                    ? matchRepository.findById(j.getMatchId()).map(Match::getCode).orElse(null)
                    : null;
            List<LedgerLineDto> lines = lineRepository.findByJournalId(j.getId()).stream().map(l -> {
                LedgerAccount acc = accountRepository.findById(l.getAccountId()).orElse(null);
                return new LedgerLineDto(
                        l.getId(),
                        acc != null ? acc.getCode() : l.getAccountId().toString(),
                        acc != null ? acc.getType().name() : "LIABILITY",
                        l.getDebit(),
                        l.getCredit()
                );
            }).toList();
            return new LedgerJournalDto(j.getId(), j.getKind(), matchCode, j.getDescription(), j.getPostedAt(), lines);
        }).toList();
    }

    // ---- Manual Withdrawals ----

    @GetMapping("/withdrawals")
    @Transactional(readOnly = true)
    public List<WalletDtos.WithdrawalDto> listWithdrawals() {
        return withdrawalRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(w -> walletService.toWithdrawalDto(w, userRepository.findById(w.getUserId()).orElse(null)))
                .toList();
    }

    @PostMapping("/withdrawals/{id}/approve")
    @Transactional
    public WalletDtos.WithdrawalDto approveWithdrawal(@PathVariable UUID id,
                                                      @RequestBody(required = false) HandleWithdrawalRequest req,
                                                      Authentication auth,
                                                      HttpServletRequest httpReq) {
        WithdrawalRequest wr = withdrawalRepository.findById(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (wr.getStatus() != WithdrawalStatus.REQUESTED) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Yêu cầu rút tiền đã được xử lý trước đó.");
        }

        UUID adminId = UUID.fromString(auth.getName());
        wr.setStatus(WithdrawalStatus.PAID);
        wr.setHandledBy(adminId);
        wr.setHandledAt(Instant.now());
        wr.setNote(req != null && req.note() != null ? req.note().trim() : "Đã chuyển khoản thành công");
        withdrawalRepository.save(wr);

        // Finalize payout in double-entry ledger: DR WITHDRAWAL_HOLD / CR PLATFORM_CASH
        ledgerService.postJournal(
                "WITHDRAWAL_PAID",
                null,
                "WITHDRAWAL_REQUEST",
                wr.getId(),
                "Chi trả yêu cầu rút tiền về " + wr.getBankInfo(),
                List.of(
                        LedgerService.LineSpec.debit(ledgerService.withdrawalHoldAccount(), wr.getAmount()),
                        LedgerService.LineSpec.credit(ledgerService.platformCashAccount(), wr.getAmount())
                )
        );

        notificationService.send(
                wr.getUserId(),
                "WITHDRAWAL_PAID",
                "Rút tiền thành công " + wr.getAmount() + "đ",
                "Yêu cầu rút tiền về " + wr.getBankInfo() + " đã được chuyển khoản. " + wr.getNote(),
                "/vi"
        );
        auditLogService.record(adminId, "PAY_WITHDRAWAL", "WITHDRAWAL_REQUEST", wr.getId().toString(),
                Map.of("status", "REQUESTED"), Map.of("status", "PAID", "note", wr.getNote()),
                httpReq.getRemoteAddr());

        return walletService.toWithdrawalDto(wr, userRepository.findById(wr.getUserId()).orElse(null));
    }

    @PostMapping("/withdrawals/{id}/reject")
    @Transactional
    public WalletDtos.WithdrawalDto rejectWithdrawal(@PathVariable UUID id,
                                                     @RequestBody(required = false) HandleWithdrawalRequest req,
                                                     Authentication auth,
                                                     HttpServletRequest httpReq) {
        WithdrawalRequest wr = withdrawalRepository.findById(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (wr.getStatus() != WithdrawalStatus.REQUESTED) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Yêu cầu rút tiền đã được xử lý trước đó.");
        }

        UUID adminId = UUID.fromString(auth.getName());
        wr.setStatus(WithdrawalStatus.REJECTED);
        wr.setHandledBy(adminId);
        wr.setHandledAt(Instant.now());
        wr.setNote(req != null && req.note() != null ? req.note().trim() : "Từ chối yêu cầu rút tiền");
        withdrawalRepository.save(wr);

        // Return held funds back to user wallet: DR WITHDRAWAL_HOLD / CR WALLET_{userId}
        ledgerService.creditWallet(
                wr.getUserId(),
                wr.getAmount(),
                "WITHDRAWAL_REFUND",
                null,
                "WITHDRAWAL_REQUEST",
                wr.getId(),
                ledgerService.withdrawalHoldAccount(),
                "Hoàn tiền về ví do từ chối yêu cầu rút tiền: " + wr.getNote()
        );

        notificationService.send(
                wr.getUserId(),
                "WITHDRAWAL_REJECTED",
                "Yêu cầu rút tiền bị từ chối – Đã hoàn ví",
                "Lý do: " + wr.getNote() + ". Số tiền đã được hoàn về Ví VeloPitch.",
                "/vi"
        );
        auditLogService.record(adminId, "REJECT_WITHDRAWAL", "WITHDRAWAL_REQUEST", wr.getId().toString(),
                Map.of("status", "REQUESTED"), Map.of("status", "REJECTED", "note", wr.getNote()),
                httpReq.getRemoteAddr());

        return walletService.toWithdrawalDto(wr, userRepository.findById(wr.getUserId()).orElse(null));
    }

    // ---- Suspicious Payments ----

    @GetMapping("/payments/suspicious")
    @Transactional(readOnly = true)
    public List<SuspiciousPaymentDto> listSuspiciousPayments() {
        return paymentRequestRepository.findByStatusOrderByCreatedAtDesc(PaymentRequestStatus.SUSPICIOUS).stream()
                .map(pr -> {
                    User u = userRepository.findById(pr.getUserId()).orElse(null);
                    String matchCode = pr.getMatchId() != null
                            ? matchRepository.findById(pr.getMatchId()).map(Match::getCode).orElse(null)
                            : null;
                    return new SuspiciousPaymentDto(
                            pr.getId(),
                            pr.getPurpose().name(),
                            u != null ? u.getFullName() : "",
                            u != null ? u.getEmail() : "",
                            matchCode,
                            pr.getAmount(),
                            pr.getAmount(),
                            pr.getGateway(),
                            pr.getGatewayOrderCode(),
                            pr.getGatewayOrderCode(),
                            pr.getStatus().name(),
                            "Số tiền hoặc nội dung chuyển khoản không khớp yêu cầu ban đầu.",
                            pr.getCreatedAt()
                    );
                })
                .toList();
    }

    @PostMapping("/payments/{id}/resolve")
    @Transactional
    public Map<String, Object> resolveSuspiciousPayment(@PathVariable UUID id,
                                                        @RequestBody ResolveSuspiciousRequest req,
                                                        Authentication auth,
                                                        HttpServletRequest httpReq) {
        PaymentRequest pr = paymentRequestRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (pr.getStatus() != PaymentRequestStatus.SUSPICIOUS) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Giao dịch này không ở trạng thái SUSPICIOUS.");
        }

        UUID adminId = UUID.fromString(auth.getName());
        PaymentRequestStatus target = req.status() != null ? req.status() : PaymentRequestStatus.FAILED;
        if (target != PaymentRequestStatus.PAID && target != PaymentRequestStatus.FAILED) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Trạng thái xử lý phải là PAID hoặc FAILED.");
        }

        pr.setStatus(target);
        if (target == PaymentRequestStatus.PAID) {
            pr.setPaidAt(Instant.now());
            long amountToCredit = req.creditAmount() != null && req.creditAmount() > 0
                    ? req.creditAmount()
                    : pr.getAmount();
            if (pr.getPurpose() == PaymentPurpose.BUY_POINTS && pr.getPointsPackageId() != null && amountToCredit == pr.getAmount()) {
                pointsService.creditPurchasedPoints(pr.getUserId(), pr.getPointsPackageId(), pr.getId(), amountToCredit);
            } else {
                ledgerService.creditWallet(
                        pr.getUserId(),
                        amountToCredit,
                        "SUSPICIOUS_MANUAL_CREDIT",
                        pr.getMatchId(),
                        "PAYMENT_REQUEST",
                        pr.getId(),
                        ledgerService.suspiciousSuspenseAccount(),
                        "Admin đối soát thủ công giao dịch nghi vấn " + pr.getGatewayOrderCode()
                );
            }
        }
        paymentRequestRepository.save(pr);

        auditLogService.record(adminId, "RESOLVE_SUSPICIOUS_PAYMENT", "PAYMENT_REQUEST", pr.getId().toString(),
                Map.of("status", "SUSPICIOUS"), Map.of("status", target.name()),
                httpReq.getRemoteAddr());

        return Map.of("id", pr.getId(), "status", pr.getStatus().name());
    }
}
