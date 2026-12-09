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
import lombok.Builder;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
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

    @Builder
    public record LedgerLineDto(UUID id, String accountCode, String accountType, long debit, long credit) {}

    @Builder
    public record LedgerJournalDto(UUID id, String kind, String matchCode, String description, Instant postedAt, List<LedgerLineDto> lines) {}

    @Builder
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
            String matchCode = Optional.ofNullable(j.getMatchId())
                    .flatMap(matchRepository::findById)
                    .map(Match::getCode)
                    .orElse(null);
            List<LedgerLineDto> lines = lineRepository.findByJournalId(j.getId()).stream().map(l -> {
                Optional<LedgerAccount> accOpt = accountRepository.findById(l.getAccountId());
                return LedgerLineDto.builder()
                        .id(l.getId())
                        .accountCode(accOpt.map(LedgerAccount::getCode).orElseGet(() -> l.getAccountId().toString()))
                        .accountType(accOpt.map(a -> a.getType().name()).orElse("LIABILITY"))
                        .debit(l.getDebit())
                        .credit(l.getCredit())
                        .build();
            }).toList();
            return LedgerJournalDto.builder()
                    .id(j.getId())
                    .kind(j.getKind())
                    .matchCode(matchCode)
                    .description(j.getDescription())
                    .postedAt(j.getPostedAt())
                    .lines(lines)
                    .build();
        }).toList();
    }

    // ---- Manual Withdrawals ----

    @GetMapping("/withdrawals")
    @Transactional(readOnly = true)
    public List<WalletDtos.WithdrawalDto> listWithdrawals() {
        return withdrawalRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(w -> walletService.toWithdrawalDto(w, userRepository.findById(w.getUserId())))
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
        wr.setNote(Optional.ofNullable(req)
                .map(HandleWithdrawalRequest::note)
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .orElse("Đã chuyển khoản thành công"));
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

        return walletService.toWithdrawalDto(wr, userRepository.findById(wr.getUserId()));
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
        wr.setNote(Optional.ofNullable(req)
                .map(HandleWithdrawalRequest::note)
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .orElse("Từ chối yêu cầu rút tiền"));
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

        return walletService.toWithdrawalDto(wr, userRepository.findById(wr.getUserId()));
    }

    // ---- Suspicious Payments ----

    @GetMapping("/payments/suspicious")
    @Transactional(readOnly = true)
    public List<SuspiciousPaymentDto> listSuspiciousPayments() {
        return paymentRequestRepository.findByStatusOrderByCreatedAtDesc(PaymentRequestStatus.SUSPICIOUS).stream()
                .map(pr -> {
                    Optional<User> userOpt = userRepository.findById(pr.getUserId());
                    String matchCode = Optional.ofNullable(pr.getMatchId())
                            .flatMap(matchRepository::findById)
                            .map(Match::getCode)
                            .orElse(null);
                    return SuspiciousPaymentDto.builder()
                            .id(pr.getId())
                            .purpose(pr.getPurpose().name())
                            .userName(userOpt.map(User::getFullName).orElse(""))
                            .userEmail(userOpt.map(User::getEmail).orElse(""))
                            .matchCode(matchCode)
                            .expectedAmount(pr.getAmount())
                            .receivedAmount(pr.getAmount())
                            .gateway(pr.getGateway())
                            .gatewayOrderCode(pr.getGatewayOrderCode())
                            .transferNote(pr.getGatewayOrderCode())
                            .status(pr.getStatus().name())
                            .reason("Số tiền hoặc nội dung chuyển khoản không khớp yêu cầu ban đầu.")
                            .createdAt(pr.getCreatedAt())
                            .build();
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
        PaymentRequestStatus target = Optional.ofNullable(req)
                .map(ResolveSuspiciousRequest::status)
                .orElse(PaymentRequestStatus.FAILED);
        if (target != PaymentRequestStatus.PAID && target != PaymentRequestStatus.FAILED) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Trạng thái xử lý phải là PAID hoặc FAILED.");
        }

        pr.setStatus(target);
        if (target == PaymentRequestStatus.PAID) {
            pr.setPaidAt(Instant.now());
            long amountToCredit = Optional.ofNullable(req)
                    .map(ResolveSuspiciousRequest::creditAmount)
                    .filter(a -> a > 0)
                    .orElse(pr.getAmount());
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
