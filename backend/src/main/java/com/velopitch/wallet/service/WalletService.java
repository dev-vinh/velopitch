package com.velopitch.wallet.service;

import com.velopitch.identity.domain.User;
import com.velopitch.identity.repo.UserRepository;
import com.velopitch.wallet.domain.WithdrawalRequest;
import com.velopitch.wallet.domain.WithdrawalStatus;
import com.velopitch.wallet.repo.LedgerAccountRepository;
import com.velopitch.wallet.repo.WithdrawalRequestRepository;
import com.velopitch.wallet.web.WalletDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class WalletService {

    private final LedgerService ledgerService;
    private final LedgerAccountRepository ledgerAccountRepository;
    private final WithdrawalRequestRepository withdrawalRepository;
    private final UserRepository userRepository;
    private final JdbcTemplate jdbcTemplate;

    @Transactional(readOnly = true)
    public WalletDtos.WalletSummaryDto getWalletSummary(UUID userId) {
        long balance = ledgerService.getWalletBalance(userId);

        List<WalletDtos.WalletTransactionDto> transactions = new ArrayList<>();
        ledgerAccountRepository.findByCode(LedgerService.walletAccountCode(userId)).ifPresent(walletAcc -> {
            String sql = """
                    SELECT j.id, j.kind, j.description, j.posted_at, l.debit, l.credit, m.code AS match_code
                    FROM ledger_lines l
                    JOIN ledger_journals j ON j.id = l.journal_id
                    LEFT JOIN matches m ON m.id = j.match_id
                    WHERE l.account_id = ?
                    ORDER BY j.posted_at DESC
                    LIMIT 100
                    """;
            jdbcTemplate.query(sql, rs -> {
                long debit = rs.getLong("debit");
                long credit = rs.getLong("credit");
                // Wallet is a LIABILITY account: credit increases balance (+), debit decreases balance (-)
                long signedAmount = credit > 0 ? credit : -debit;
                transactions.add(WalletDtos.WalletTransactionDto.builder()
                        .id(UUID.fromString(rs.getString("id")))
                        .kind(rs.getString("kind"))
                        .amount(signedAmount)
                        .description(rs.getString("description"))
                        .matchCode(rs.getString("match_code"))
                        .createdAt(Optional.ofNullable(rs.getTimestamp("posted_at"))
                                .map(Timestamp::toInstant)
                                .orElse(null))
                        .build());
            }, walletAcc.getId());
        });

        Optional<User> userOpt = userRepository.findById(userId);
        List<WalletDtos.WithdrawalDto> withdrawals = withdrawalRepository.findByUserIdOrderByCreatedAtDesc(userId)
                .stream()
                .map(w -> toWithdrawalDto(w, userOpt))
                .toList();

        return WalletDtos.WalletSummaryDto.builder()
                .balance(balance)
                .transactions(transactions)
                .withdrawals(withdrawals)
                .build();
    }

    @Transactional
    public WalletDtos.WithdrawalDto requestWithdrawal(UUID userId, WalletDtos.CreateWithdrawalRequest req) {
        WithdrawalRequest wr = WithdrawalRequest.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .amount(req.amount())
                .bankInfo(req.bankInfo().trim())
                .status(WithdrawalStatus.REQUESTED)
                .build();
        withdrawalRepository.save(wr);

        // Immediately hold funds in WITHDRAWAL_HOLD inside the same transaction to prevent double-withdrawal
        ledgerService.debitWallet(
                userId,
                req.amount(),
                "WITHDRAWAL_REQUEST",
                null,
                "WITHDRAWAL_REQUEST",
                wr.getId(),
                ledgerService.withdrawalHoldAccount(),
                "Yêu cầu rút tiền về " + wr.getBankInfo()
        );

        return toWithdrawalDto(wr, userRepository.findById(userId));
    }

    public WalletDtos.WithdrawalDto toWithdrawalDto(WithdrawalRequest w, Optional<User> userOpt) {
        return WalletDtos.WithdrawalDto.builder()
                .id(w.getId())
                .userId(w.getUserId())
                .userName(userOpt.map(User::getFullName).orElse(""))
                .userEmail(userOpt.map(User::getEmail).orElse(""))
                .amount(w.getAmount())
                .bankInfo(w.getBankInfo())
                .status(w.getStatus().name())
                .note(w.getNote())
                .handledAt(w.getHandledAt())
                .createdAt(w.getCreatedAt())
                .build();
    }
}
