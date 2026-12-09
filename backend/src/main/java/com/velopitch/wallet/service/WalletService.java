package com.velopitch.wallet.service;

import com.velopitch.identity.domain.User;
import com.velopitch.identity.repo.UserRepository;
import com.velopitch.wallet.domain.LedgerAccount;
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
        LedgerAccount walletAcc = ledgerAccountRepository.findByCode(LedgerService.walletAccountCode(userId))
                .orElse(null);

        if (walletAcc != null) {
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
                Timestamp postedAt = rs.getTimestamp("posted_at");
                transactions.add(new WalletDtos.WalletTransactionDto(
                        UUID.fromString(rs.getString("id")),
                        rs.getString("kind"),
                        signedAmount,
                        rs.getString("description"),
                        rs.getString("match_code"),
                        postedAt != null ? postedAt.toInstant() : null
                ));
            }, walletAcc.getId());
        }

        User user = userRepository.findById(userId).orElse(null);
        List<WalletDtos.WithdrawalDto> withdrawals = withdrawalRepository.findByUserIdOrderByCreatedAtDesc(userId)
                .stream()
                .map(w -> toWithdrawalDto(w, user))
                .toList();

        return new WalletDtos.WalletSummaryDto(balance, transactions, withdrawals);
    }

    @Transactional
    public WalletDtos.WithdrawalDto requestWithdrawal(UUID userId, WalletDtos.CreateWithdrawalRequest req) {
        WithdrawalRequest wr = new WithdrawalRequest();
        wr.setId(UUID.randomUUID());
        wr.setUserId(userId);
        wr.setAmount(req.amount());
        wr.setBankInfo(req.bankInfo().trim());
        wr.setStatus(WithdrawalStatus.REQUESTED);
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

        User user = userRepository.findById(userId).orElse(null);
        return toWithdrawalDto(wr, user);
    }

    public WalletDtos.WithdrawalDto toWithdrawalDto(WithdrawalRequest w, User user) {
        return new WalletDtos.WithdrawalDto(
                w.getId(),
                w.getUserId(),
                user != null ? user.getFullName() : "",
                user != null ? user.getEmail() : "",
                w.getAmount(),
                w.getBankInfo(),
                w.getStatus().name(),
                w.getNote(),
                w.getHandledAt(),
                w.getCreatedAt()
        );
    }
}
