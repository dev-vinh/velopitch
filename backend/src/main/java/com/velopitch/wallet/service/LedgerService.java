package com.velopitch.wallet.service;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.wallet.domain.*;
import com.velopitch.wallet.repo.LedgerAccountRepository;
import com.velopitch.wallet.repo.LedgerJournalRepository;
import com.velopitch.wallet.repo.LedgerLineRepository;
import com.velopitch.wallet.repo.WalletBalanceRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Append-only double-entry accounting ledger service.
 * Enforces SUM(debit) == SUM(credit) in every journal and updates wallet_balances inside the same transaction.
 */
@Service
@RequiredArgsConstructor
public class LedgerService {

    public static final String ACC_PLATFORM_CASH = "PLATFORM_CASH";
    public static final String ACC_REVENUE_POINTS = "REVENUE_POINTS";
    public static final String ACC_WITHDRAWAL_HOLD = "WITHDRAWAL_HOLD";
    public static final String ACC_SUSPENSE_SUSPICIOUS = "SUSPENSE_SUSPICIOUS";

    private final LedgerAccountRepository accountRepository;
    private final LedgerJournalRepository journalRepository;
    private final LedgerLineRepository lineRepository;
    private final WalletBalanceRepository walletBalanceRepository;
    private final JdbcTemplate jdbcTemplate;

    public record LineSpec(LedgerAccount account, long debit, long credit) {
        public static LineSpec debit(LedgerAccount account, long amount) {
            return new LineSpec(account, amount, 0);
        }

        public static LineSpec credit(LedgerAccount account, long amount) {
            return new LineSpec(account, 0, amount);
        }
    }

    public static String walletAccountCode(UUID userId) {
        return "WALLET_USER_" + userId;
    }

    public static String escrowAccountCode(String matchCode) {
        return "ESCROW_MATCH_" + matchCode.toUpperCase();
    }

    public static String ownerPayableAccountCode(UUID ownerUserId) {
        return "OWNER_PAYABLE_" + ownerUserId;
    }

    @Transactional
    public LedgerAccount getOrCreateAccount(String code,
                                            LedgerAccountType type,
                                            UUID ownerUserId,
                                            UUID matchId,
                                            UUID teamId) {
        return accountRepository.findByCode(code).orElseGet(() -> {
            UUID id = UUID.randomUUID();
            jdbcTemplate.update("""
                    INSERT INTO ledger_accounts (id, code, type, owner_user_id, match_id, team_id, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT (code) DO NOTHING
                    """, id, code, type.name(), ownerUserId, matchId, teamId, java.sql.Timestamp.from(Instant.now()));
            return accountRepository.findByCode(code)
                    .orElseThrow(() -> new IllegalStateException("Failed to create ledger account " + code));
        });
    }

    @Transactional
    public LedgerAccount platformCashAccount() {
        return getOrCreateAccount(ACC_PLATFORM_CASH, LedgerAccountType.ASSET, null, null, null);
    }

    @Transactional
    public LedgerAccount revenuePointsAccount() {
        return getOrCreateAccount(ACC_REVENUE_POINTS, LedgerAccountType.REVENUE, null, null, null);
    }

    @Transactional
    public LedgerAccount withdrawalHoldAccount() {
        return getOrCreateAccount(ACC_WITHDRAWAL_HOLD, LedgerAccountType.LIABILITY, null, null, null);
    }

    @Transactional
    public LedgerAccount suspiciousSuspenseAccount() {
        return getOrCreateAccount(ACC_SUSPENSE_SUSPICIOUS, LedgerAccountType.LIABILITY, null, null, null);
    }

    @Transactional
    public LedgerAccount walletAccount(UUID userId) {
        return getOrCreateAccount(walletAccountCode(userId), LedgerAccountType.LIABILITY, userId, null, null);
    }

    @Transactional
    public LedgerAccount escrowAccount(UUID matchId, String matchCode) {
        return getOrCreateAccount(escrowAccountCode(matchCode), LedgerAccountType.LIABILITY, null, matchId, null);
    }

    @Transactional
    public LedgerAccount ownerPayableAccount(UUID ownerUserId) {
        return getOrCreateAccount(ownerPayableAccountCode(ownerUserId), LedgerAccountType.LIABILITY, ownerUserId, null, null);
    }

    @Transactional
    public LedgerJournal postJournal(String kind,
                                     UUID matchId,
                                     String referenceType,
                                     UUID referenceId,
                                     String description,
                                     List<LineSpec> lines) {
        if (lines == null || lines.size() < 2) {
            throw new IllegalArgumentException("Double-entry journal requires at least 2 lines");
        }
        long totalDebit = 0;
        long totalCredit = 0;
        for (LineSpec line : lines) {
            boolean validOneSide = (line.debit() > 0 && line.credit() == 0) || (line.credit() > 0 && line.debit() == 0);
            if (!validOneSide) {
                throw new IllegalArgumentException("Each ledger line must have strictly one positive debit or credit");
            }
            totalDebit += line.debit();
            totalCredit += line.credit();
        }
        if (totalDebit != totalCredit || totalDebit <= 0) {
            throw new IllegalStateException("Unbalanced ledger journal: debit=" + totalDebit + ", credit=" + totalCredit);
        }

        LedgerJournal journal = LedgerJournal.builder()
                .id(UUID.randomUUID())
                .kind(kind)
                .matchId(matchId)
                .referenceType(referenceType)
                .referenceId(referenceId)
                .description(description)
                .postedAt(Instant.now())
                .build();
        journalRepository.save(journal);

        for (LineSpec spec : lines) {
            LedgerLine line = LedgerLine.builder()
                    .id(UUID.randomUUID())
                    .journalId(journal.getId())
                    .accountId(spec.account().getId())
                    .debit(spec.debit())
                    .credit(spec.credit())
                    .build();
            lineRepository.save(line);
        }

        return journal;
    }

    /**
     * Atomically credits a user's wallet balance AND posts a balanced double-entry journal (DR source / CR wallet).
     */
    @Transactional
    public LedgerJournal creditWallet(UUID userId,
                                      long amount,
                                      String kind,
                                      UUID matchId,
                                      String referenceType,
                                      UUID referenceId,
                                      LedgerAccount sourceAccount,
                                      String description) {
        if (amount <= 0) throw new IllegalArgumentException("Credit amount must be positive");
        WalletBalance wallet = getOrInitWalletForUpdate(userId);
        wallet.setBalance(wallet.getBalance() + amount);
        walletBalanceRepository.save(wallet);

        LedgerAccount walletAcc = walletAccount(userId);
        return postJournal(
                kind, matchId, referenceType, referenceId, description,
                List.of(LineSpec.debit(sourceAccount, amount), LineSpec.credit(walletAcc, amount))
        );
    }

    /**
     * Atomically debits a user's wallet balance AND posts a balanced double-entry journal (DR wallet / CR dest).
     */
    @Transactional
    public LedgerJournal debitWallet(UUID userId,
                                     long amount,
                                     String kind,
                                     UUID matchId,
                                     String referenceType,
                                     UUID referenceId,
                                     LedgerAccount destAccount,
                                     String description) {
        if (amount <= 0) throw new IllegalArgumentException("Debit amount must be positive");
        WalletBalance wallet = getOrInitWalletForUpdate(userId);
        if (wallet.getBalance() < amount) {
            throw new BusinessException(ErrorCode.INSUFFICIENT_WALLET);
        }
        wallet.setBalance(wallet.getBalance() - amount);
        walletBalanceRepository.save(wallet);

        LedgerAccount walletAcc = walletAccount(userId);
        return postJournal(
                kind, matchId, referenceType, referenceId, description,
                List.of(LineSpec.debit(walletAcc, amount), LineSpec.credit(destAccount, amount))
        );
    }

    @Transactional
    public WalletBalance getOrInitWalletForUpdate(UUID userId) {
        jdbcTemplate.update("""
                INSERT INTO wallet_balances (user_id, balance, version, updated_at)
                VALUES (?, 0, 0, ?)
                ON CONFLICT (user_id) DO NOTHING
                """, userId, java.sql.Timestamp.from(Instant.now()));
        return walletBalanceRepository.findByUserIdForUpdate(userId)
                .orElseThrow(() -> new IllegalStateException("Wallet row missing for user " + userId));
    }

    @Transactional(readOnly = true)
    public long getWalletBalance(UUID userId) {
        return walletBalanceRepository.findById(userId).map(WalletBalance::getBalance).orElse(0L);
    }
}
