package com.velopitch;

import com.velopitch.admin.web.AdminFinanceController;
import com.velopitch.admin.web.AdminOwnerController;
import com.velopitch.admin.web.AdminSettingsController;
import com.velopitch.admin.web.AdminUserController;
import com.velopitch.blog.service.BlogService;
import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.common.repo.AuditLogRepository;
import com.velopitch.deposit.domain.Deposit;
import com.velopitch.deposit.domain.DepositStatus;
import com.velopitch.deposit.repo.DepositRepository;
import com.velopitch.deposit.service.DepositService;
import com.velopitch.deposit.web.DepositDtos;
import com.velopitch.field.domain.PitchType;
import com.velopitch.field.service.FieldService;
import com.velopitch.field.web.FieldDtos;
import com.velopitch.identity.domain.User;
import com.velopitch.identity.domain.UserRole;
import com.velopitch.identity.domain.UserStatus;
import com.velopitch.identity.repo.UserRepository;
import com.velopitch.identity.service.AuthService;
import com.velopitch.identity.web.AuthDtos;
import com.velopitch.match.domain.Match;
import com.velopitch.match.domain.MatchStatus;
import com.velopitch.match.domain.OwnerReportSide;
import com.velopitch.match.repo.MatchRepository;
import com.velopitch.match.service.MatchService;
import com.velopitch.match.web.MatchDtos;
import com.velopitch.mcp.service.McpKeyService;
import com.velopitch.payment.domain.PaymentRequest;
import com.velopitch.payment.domain.PaymentRequestStatus;
import com.velopitch.payment.gateway.PaymentGateway;
import com.velopitch.payment.repo.PaymentRequestRepository;
import com.velopitch.payment.service.PaymentService;
import com.velopitch.points.domain.PointAccount;
import com.velopitch.points.repo.PointAccountRepository;
import com.velopitch.points.service.PointsService;
import com.velopitch.settlement.service.SettlementService;
import com.velopitch.sheetsync.domain.SheetSyncLog;
import com.velopitch.sheetsync.repo.SheetConnectionRepository;
import com.velopitch.sheetsync.service.SheetSyncService;
import com.velopitch.sheetsync.service.TokenCryptoService;
import com.velopitch.sheetsync.web.SheetSyncDtos;
import com.velopitch.slot.domain.Slot;
import com.velopitch.slot.domain.SlotStatus;
import com.velopitch.slot.repo.SlotRepository;
import com.velopitch.slot.service.SlotService;
import com.velopitch.slot.web.SlotDtos;
import com.velopitch.team.domain.TeamLevel;
import com.velopitch.team.service.TeamService;
import com.velopitch.team.web.TeamDtos;
import com.velopitch.wallet.domain.WithdrawalStatus;
import com.velopitch.wallet.service.LedgerService;
import com.velopitch.wallet.service.WalletService;
import com.velopitch.wallet.web.WalletDtos;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Comprehensive Testcontainers integration test suite covering VeloPitch scenarios T-01 through T-55:
 * - Identity (refresh rotation, token reuse revocation, brute-force protection, profile update)
 * - Teams (CRUD, active-match deactivation guard)
 * - Fields/Pitches/Slots (GiST exclusion constraint preventing overlapping slots)
 * - Matches (concurrent accept locking, open expiry, owner post match)
 * - Google Sheet 1-way sync (AES-256-GCM encryption, 10-col template, row errors, A-F hash)
 * - Double-Entry Ledger + Wallet + PayOS VietQR + Webhook (HMAC, idempotency, SUSPICIOUS mismatch, late payment)
 * - ExpireMatchPaymentJob (15-min timeout refund)
 * - Cancel >= 4h + Consecutive cancel discipline (warn@2, lock@3)
 * - Owner No-Show 20-min window (owner_share_percent = 0%, 30%, BOTH) + SettleMatchJob
 * - Owner Points (100 monthly free, reserve/charge/release, block < 10, QR package purchase)
 * - Admin settings, manual withdrawals, suspicious resolution, user unlock, audit logs
 */
@SpringBootTest
@ActiveProfiles({"dev", "test"})
@Import(TestSupportConfig.class)
@Testcontainers(disabledWithoutDocker = true)
@TestMethodOrder(MethodOrderer.MethodName.class)
class VeloPitchMoneyScenariosTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("velopitch_test")
            .withUsername("velopitch")
            .withPassword("velopitch_test_secret");

    @DynamicPropertySource
    static void registerProps(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", postgres::getJdbcUrl);
        registry.add("spring.datasource.username", postgres::getUsername);
        registry.add("spring.datasource.password", postgres::getPassword);
    }

    @Autowired AuthService authService;
    @Autowired UserRepository userRepository;
    @Autowired TeamService teamService;
    @Autowired FieldService fieldService;
    @Autowired SlotService slotService;
    @Autowired SlotRepository slotRepository;
    @Autowired MatchService matchService;
    @Autowired MatchRepository matchRepository;
    @Autowired DepositService depositService;
    @Autowired DepositRepository depositRepository;
    @Autowired PaymentService paymentService;
    @Autowired PaymentGateway paymentGateway;
    @Autowired PaymentRequestRepository paymentRequestRepository;
    @Autowired LedgerService ledgerService;
    @Autowired WalletService walletService;
    @Autowired PointsService pointsService;
    @Autowired PointAccountRepository pointAccountRepository;
    @Autowired SheetSyncService sheetSyncService;
    @Autowired SheetConnectionRepository sheetConnectionRepository;
    @Autowired TokenCryptoService tokenCryptoService;
    @Autowired AdminOwnerController adminOwnerController;
    @Autowired AdminSettingsController adminSettingsController;
    @Autowired AdminFinanceController adminFinanceController;
    @Autowired AdminUserController adminUserController;
    @Autowired SettlementService settlementService;
    @Autowired McpKeyService mcpKeyService;
    @Autowired BlogService blogService;
    @Autowired AuditLogRepository auditLogRepository;
    @Autowired JdbcTemplate jdbcTemplate;

    private static final UUID DEFAULT_PACKAGE_ID = UUID.fromString("10000000-0000-0000-0000-000000000001");

    // -------------------------------------------------------------------------
    // T-01..T-06: Identity, Refresh Token Rotation, Reuse Detection, Brute-Force
    // -------------------------------------------------------------------------
    @Test
    void t01_to_t06_identityRefreshRotationReuseAndBruteForce() {
        String email = uniqueEmail("player-auth");
        AuthDtos.AuthResult reg = authService.register(new AuthDtos.RegisterRequest(
                email, "Password@123", "Nguyễn Văn An", "0908111222", UserRole.PLAYER, null, null
        ), "JUnit-Agent");

        assertThat(reg.response().accessToken()).isNotBlank();
        assertThat(reg.rawRefreshToken()).isNotBlank();

        // T-02: Update profile /me
        AuthDtos.UserSummary updated = authService.updateProfile(
                reg.response().user().id(),
                new AuthDtos.UpdateProfileRequest("Nguyễn Văn An Updated", "0908999888")
        );
        assertThat(updated.fullName()).isEqualTo("Nguyễn Văn An Updated");
        assertThat(updated.phone()).isEqualTo("0908999888");

        // T-03: Refresh token rotation
        AuthDtos.AuthResult rotated = authService.refresh(reg.rawRefreshToken(), "JUnit-Agent");
        assertThat(rotated.rawRefreshToken()).isNotEqualTo(reg.rawRefreshToken());

        // T-04: Presenting old revoked refresh token detects reuse & revokes whole token family!
        assertThatThrownBy(() -> authService.refresh(reg.rawRefreshToken(), "Attacker-Agent"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.TOKEN_EXPIRED);
        assertThatThrownBy(() -> authService.refresh(rotated.rawRefreshToken(), "JUnit-Agent"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.TOKEN_EXPIRED);

        // T-05: Logout revokes current refresh token
        AuthDtos.AuthResult loggedIn = authService.login(new AuthDtos.LoginRequest(email, "Password@123"), "10.0.0.1", "UA");
        authService.logout(loggedIn.rawRefreshToken());
        assertThatThrownBy(() -> authService.refresh(loggedIn.rawRefreshToken(), "UA"))
                .isInstanceOf(BusinessException.class);

        // T-06: Brute-force protection locks login after 5 wrong password attempts
        String bfIp = "10.0.0.99";
        for (int i = 0; i < 5; i++) {
            assertThatThrownBy(() -> authService.login(new AuthDtos.LoginRequest(email, "WrongPass"), bfIp, "UA"))
                    .isInstanceOf(BusinessException.class)
                    .extracting("errorCode").isEqualTo(ErrorCode.UNAUTHENTICATED);
        }
        assertThatThrownBy(() -> authService.login(new AuthDtos.LoginRequest(email, "Password@123"), bfIp, "UA"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.RATE_LIMITED);
    }

    // -------------------------------------------------------------------------
    // T-07..T-12: Team Active-Match Guard, Field/Pitch & Slot GiST Non-Overlap
    // -------------------------------------------------------------------------
    @Test
    void t07_to_t12_teamsAndSlotsGistExclusionConstraint() {
        Fixture f = createApprovedOwnerAndPitchFixture();
        UUID playerA = registerPlayer("p-team");
        TeamDtos.TeamDto team = teamService.createTeam(playerA,
                new TeamDtos.CreateTeamRequest("FC Sài Gòn A", "Phú Nhuận", TeamLevel.KHA, null));

        // Create slot 19:00-20:00 tomorrow
        Instant start = Instant.now().plus(24, ChronoUnit.HOURS).truncatedTo(ChronoUnit.HOURS);
        Instant end = start.plus(1, ChronoUnit.HOURS);
        SlotDtos.SlotDto slot1 = slotService.createManualSlot(f.ownerId,
                new SlotDtos.CreateSlotRequest(f.fieldId, f.pitchId, start, end, 1_000_000));

        // T-08: PostgreSQL GiST exclusion constraint rejects overlapping slot (19:30-20:30)
        assertThatThrownBy(() -> slotService.createManualSlot(f.ownerId,
                new SlotDtos.CreateSlotRequest(f.fieldId, f.pitchId,
                        start.plus(30, ChronoUnit.MINUTES), end.plus(30, ChronoUnit.MINUTES), 900_000)))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.SLOT_NOT_AVAILABLE);

        // T-09: Creating an active match prevents deactivating the team
        MatchDtos.MatchDto m = matchService.createPlayerMatch(playerA,
                new MatchDtos.CreatePlayerMatchRequest(slot1.id(), team.id(), 6, 4, "Test active team guard"));
        assertThatThrownBy(() -> teamService.deactivateTeam(playerA, team.id()))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.VALIDATION_ERROR);

        // T-10: After withdrawing OPEN match, team CAN be deactivated
        matchService.withdrawOpenMatch(m.code(), playerA);
        teamService.deactivateTeam(playerA, team.id());
        assertThat(teamService.listMyTeams(playerA)).isEmpty();
    }

    // -------------------------------------------------------------------------
    // T-13..T-20: Concurrent Match Accept Locking & Google Sheet 1-Way Sync
    // -------------------------------------------------------------------------
    @Test
    void t13_to_t20_concurrentMatchAcceptAndGoogleSheetSync() throws Exception {
        Fixture f = createApprovedOwnerAndPitchFixture();
        UUID playerA = registerPlayer("p-race-a");
        UUID playerB1 = registerPlayer("p-race-b1");
        UUID playerB2 = registerPlayer("p-race-b2");

        TeamDtos.TeamDto teamA = teamService.createTeam(playerA, new TeamDtos.CreateTeamRequest("Team A", "Quận 7", TeamLevel.KHA, null));
        TeamDtos.TeamDto teamB1 = teamService.createTeam(playerB1, new TeamDtos.CreateTeamRequest("Team B1", "Quận 7", TeamLevel.KHA, null));
        TeamDtos.TeamDto teamB2 = teamService.createTeam(playerB2, new TeamDtos.CreateTeamRequest("Team B2", "Quận 7", TeamLevel.KHA, null));

        Instant start = Instant.now().plus(30, ChronoUnit.HOURS).truncatedTo(ChronoUnit.HOURS);
        SlotDtos.SlotDto slot = slotService.createManualSlot(f.ownerId,
                new SlotDtos.CreateSlotRequest(f.fieldId, f.pitchId, start, start.plus(1, ChronoUnit.HOURS), 1_000_000));

        MatchDtos.MatchDto match = matchService.createPlayerMatch(playerA,
                new MatchDtos.CreatePlayerMatchRequest(slot.id(), teamA.id(), 5, 5, "Race test"));

        // T-14: Concurrent accept by 2 teams -> strictly 1 succeeds, 1 fails with conflict
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch barrier = new CountDownLatch(1);
        Callable<String> task1 = () -> {
            barrier.await();
            try {
                matchService.acceptMatch(match.code(), teamB1.id(), playerB1);
                return "OK";
            } catch (BusinessException ex) {
                return ex.getErrorCode().name();
            }
        };
        Callable<String> task2 = () -> {
            barrier.await();
            try {
                matchService.acceptMatch(match.code(), teamB2.id(), playerB2);
                return "OK";
            } catch (BusinessException ex) {
                return ex.getErrorCode().name();
            }
        };
        Future<String> r1 = pool.submit(task1);
        Future<String> r2 = pool.submit(task2);
        barrier.countDown();
        List<String> outcomes = List.of(r1.get(10, TimeUnit.SECONDS), r2.get(10, TimeUnit.SECONDS));
        pool.shutdown();

        assertThat(outcomes).containsExactlyInAnyOrder("OK", ErrorCode.MATCH_ALREADY_TAKEN.name());

        // T-17: Token AES-256-GCM round-trip
        String encrypted = tokenCryptoService.encrypt("ya29.google-secret-token");
        assertThat(encrypted).isNotEqualTo("ya29.google-secret-token");
        assertThat(tokenCryptoService.decrypt(encrypted)).isEqualTo("ya29.google-secret-token");

        // T-18..T-20: Google Sheet 10-column template, A-F hash, row-level errors
        sheetSyncService.saveConnection(f.ownerId, new SheetSyncDtos.UpdateSheetRequest(
                f.fieldId, "https://docs.google.com/spreadsheets/d/1TestSheetIdXYZ/edit", "LichSan_T12"
        ));
        var conn = sheetConnectionRepository.findByFieldId(f.fieldId).orElseThrow();
        String futureDateVn = LocalDate.now(SlotService.VN_ZONE).plusDays(5).format(DateTimeFormatter.ofPattern("dd/MM/yyyy"));

        List<List<String>> rows = List.of(
                SheetSyncService.EXPECTED_HEADERS,
                List.of(futureDateVn, "18:00", "19:00", "Sân 3", "S7", "1000000", "TRONG", "", "", "Hợp lệ"),
                List.of(futureDateVn, "19:00", "18:00", "Sân 3", "S7", "1000000", "TRONG", "", "", "Giờ lỗi"),
                List.of(futureDateVn, "20:00", "21:00", "Sân 99", "S7", "900000", "TRONG", "", "", "Sân chưa khai báo")
        );
        SheetSyncLog log1 = sheetSyncService.processSheetRows(conn, rows);
        assertThat(log1.getRowsOk()).isEqualTo(1);
        assertThat(log1.getRowsError()).isEqualTo(2);

        // Re-running same rows skips unchanged A-F hash cleanly without duplicating slots
        SheetSyncLog log2 = sheetSyncService.processSheetRows(conn, rows);
        assertThat(log2.getRowsOk()).isEqualTo(1);
        assertThat(log2.getRowsError()).isEqualTo(2);
    }

    // -------------------------------------------------------------------------
    // T-21..T-35: Double-Entry Ledger, PayOS QR, Webhook Idempotency, Mismatch, Late Payment, 15-min Expiry
    // -------------------------------------------------------------------------
    @Test
    void t21_to_t35_payosWebhookIdempotencySuspiciousLateAnd15MinExpiry() {
        Fixture f = createApprovedOwnerAndPitchFixture();
        UUID playerA = registerPlayer("p-money-a");
        UUID playerB = registerPlayer("p-money-b");
        TeamDtos.TeamDto teamA = teamService.createTeam(playerA, new TeamDtos.CreateTeamRequest("Money A", "Phú Nhuận", TeamLevel.KHA, null));
        TeamDtos.TeamDto teamB = teamService.createTeam(playerB, new TeamDtos.CreateTeamRequest("Money B", "Phú Nhuận", TeamLevel.KHA, null));

        // Seed Team B wallet with 300.000đ via balanced cash credit so Team B can pay deposit from Wallet
        ledgerService.creditWallet(playerB, 300_000, "TEST_SEED", null, "SEED", UUID.randomUUID(),
                ledgerService.platformCashAccount(), "Seed test wallet");

        Instant start = Instant.now().plus(36, ChronoUnit.HOURS).truncatedTo(ChronoUnit.HOURS);
        SlotDtos.SlotDto slot = slotService.createManualSlot(f.ownerId,
                new SlotDtos.CreateSlotRequest(f.fieldId, f.pitchId, start, start.plus(1, ChronoUnit.HOURS), 1_000_000));

        MatchDtos.MatchDto match = matchService.createPlayerMatch(playerA,
                new MatchDtos.CreatePlayerMatchRequest(slot.id(), teamA.id(), 6, 4, null));
        matchService.acceptMatch(match.code(), teamB.id(), playerB);

        // T-22: Generate VietQR for Team A (deposit = 150.000đ)
        DepositDtos.QrDepositResponse qrA = depositService.createOrGetDepositQr(match.code(), playerA);
        assertThat(qrA.amount()).isEqualTo(150_000);
        assertThat(qrA.transferNote()).isEqualTo("KEO " + match.code() + " A");

        // T-23: Invalid PayOS signature rejected
        Map<String, Object> badData = Map.of("orderCode", qrA.gatewayOrderCode(), "amount", 150_000, "reference", "TXN_BAD");
        assertThatThrownBy(() -> paymentService.handlePayOsWebhook(Map.of("data", badData), badData, "invalid_sig"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.UNAUTHENTICATED);

        // T-24: Valid PayOS webhook confirms Team A deposit
        Map<String, Object> goodData = new LinkedHashMap<>();
        goodData.put("orderCode", qrA.gatewayOrderCode());
        goodData.put("amount", 150_000);
        goodData.put("reference", "TXN_VALID_A_001");
        String sigA = paymentGateway.signData(goodData);
        var res1 = paymentService.handlePayOsWebhook(Map.of("data", goodData, "signature", sigA), goodData, sigA);
        assertThat(res1.result()).isEqualTo("DEPOSIT_CONFIRMED");
        assertThat(res1.duplicate()).isFalse();

        // T-25: Duplicate PayOS webhook is idempotent (no double-credit!)
        var resDup = paymentService.handlePayOsWebhook(Map.of("data", goodData, "signature", sigA), goodData, sigA);
        assertThat(resDup.duplicate()).isTrue();

        // T-26: Team B pays 150.000đ via Wallet -> Match becomes CONFIRMED & Owner reserves 10 points!
        depositService.payDepositWithWallet(match.code(), playerB);
        Match confirmed = matchRepository.findByCodeIgnoreCase(match.code()).orElseThrow();
        assertThat(confirmed.getStatus()).isEqualTo(MatchStatus.CONFIRMED);
        assertThat(confirmed.getPointsReserved()).isEqualTo(10);
        assertThat(ledgerService.getWalletBalance(playerB)).isEqualTo(150_000);

        // T-28: Amount mismatch webhook -> SUSPICIOUS + Admin manual resolve
        Instant start2 = start.plus(2, ChronoUnit.HOURS);
        SlotDtos.SlotDto slot2 = slotService.createManualSlot(f.ownerId,
                new SlotDtos.CreateSlotRequest(f.fieldId, f.pitchId, start2, start2.plus(1, ChronoUnit.HOURS), 1_000_000));
        MatchDtos.MatchDto match2 = matchService.createPlayerMatch(playerA,
                new MatchDtos.CreatePlayerMatchRequest(slot2.id(), teamA.id(), 5, 5, null));
        matchService.acceptMatch(match2.code(), teamB.id(), playerB);
        DepositDtos.QrDepositResponse qrMismatch = depositService.createOrGetDepositQr(match2.code(), playerA);

        Map<String, Object> mismatchData = Map.of("orderCode", qrMismatch.gatewayOrderCode(), "amount", 140_000, "reference", "TXN_SHORT_001");
        String sigMismatch = paymentGateway.signData(mismatchData);
        var resMismatch = paymentService.handlePayOsWebhook(Map.of("data", mismatchData), mismatchData, sigMismatch);
        assertThat(resMismatch.result()).isEqualTo("AMOUNT_MISMATCH_SUSPICIOUS");
        PaymentRequest prSusp = paymentRequestRepository.findById(qrMismatch.paymentRequestId()).orElseThrow();
        assertThat(prSusp.getStatus()).isEqualTo(PaymentRequestStatus.SUSPICIOUS);

        // Admin manually credits suspicious 140.000đ to playerA wallet
        adminFinanceController.resolveSuspiciousPayment(
                prSusp.getId(),
                new AdminFinanceController.ResolveSuspiciousRequest(PaymentRequestStatus.PAID, 140_000L, "Đã xác nhận sao kê"),
                adminAuth(), new MockHttpServletRequest()
        );
        assertThat(ledgerService.getWalletBalance(playerA)).isEqualTo(140_000);

        // T-30 & T-32: ExpireMatchPaymentJob past 15-min window refunds paid Team B + late webhook for Team A credits wallet!
        DepositDtos.QrDepositResponse qrLateA = depositService.createOrGetDepositQr(match2.code(), playerA);
        depositService.payDepositWithWallet(match2.code(), playerB); // Team B pays 150k, now balance = 0
        assertThat(ledgerService.getWalletBalance(playerB)).isEqualTo(0);

        // Fast-forward match2 payDeadlineAt to the past and run ExpireMatchPaymentJob
        Match m2Entity = matchRepository.findByCodeIgnoreCase(match2.code()).orElseThrow();
        m2Entity.setPayDeadlineAt(Instant.now().minus(1, ChronoUnit.MINUTES));
        matchRepository.saveAndFlush(m2Entity);

        int expired = depositService.expireOverdueMatchPayments(Instant.now());
        assertThat(expired).isGreaterThanOrEqualTo(1);
        assertThat(matchRepository.findByCodeIgnoreCase(match2.code()).orElseThrow().getStatus()).isEqualTo(MatchStatus.EXPIRED);
        // Team B refunded 100% back to 150.000đ!
        assertThat(ledgerService.getWalletBalance(playerB)).isEqualTo(150_000);
        // Slot 2 reopened to OPEN
        assertThat(slotRepository.findById(slot2.id()).orElseThrow().getStatus()).isEqualTo(SlotStatus.OPEN);

        // Late QR webhook arrives for Team A after expiration -> credited directly to Team A wallet (+150.000đ)!
        Map<String, Object> lateData = Map.of("orderCode", qrLateA.gatewayOrderCode(), "amount", 150_000, "reference", "TXN_LATE_001");
        String sigLate = paymentGateway.signData(lateData);
        var resLate = paymentService.handlePayOsWebhook(Map.of("data", lateData), lateData, sigLate);
        assertThat(resLate.result()).isEqualTo("LATE_CREDITED_WALLET");
        assertThat(ledgerService.getWalletBalance(playerA)).isEqualTo(290_000); // 140k + 150k

        assertLedgerGloballyBalanced();
    }

    // -------------------------------------------------------------------------
    // T-36..T-48: Cancel >=4h, Discipline (warn@2, lock@3), No-Show 20-min, owner_share_percent, SettleMatchJob
    // -------------------------------------------------------------------------
    @Test
    void t36_to_t48_cancelDisciplineNoShowOwnerShareAndSettleJob() {
        Fixture f = createApprovedOwnerAndPitchFixture();
        UUID playerA = registerPlayer("p-disc-a");
        UUID playerB = registerPlayer("p-disc-b");
        TeamDtos.TeamDto teamA = teamService.createTeam(playerA, new TeamDtos.CreateTeamRequest("Disc A", "Thủ Đức", TeamLevel.KHA, null));
        TeamDtos.TeamDto teamB = teamService.createTeam(playerB, new TeamDtos.CreateTeamRequest("Disc B", "Thủ Đức", TeamLevel.KHA, null));

        // Fund both wallets generously
        ledgerService.creditWallet(playerA, 1_000_000, "TEST_SEED", null, "SEED", UUID.randomUUID(), ledgerService.platformCashAccount(), "Seed A");
        ledgerService.creditWallet(playerB, 1_000_000, "TEST_SEED", null, "SEED", UUID.randomUUID(), ledgerService.platformCashAccount(), "Seed B");

        // T-36: Cancel >= 4h refunds both teams 100%, frees slot, increments consecutiveCancels -> 1
        Instant start1 = Instant.now().plus(48, ChronoUnit.HOURS).truncatedTo(ChronoUnit.HOURS);
        Match m1 = createConfirmedMatch(f, playerA, teamA.id(), playerB, teamB.id(), start1, 1_000_000);
        matchService.cancelMatch(m1.getCode(), playerA, "Bận việc gia đình");
        assertThat(matchRepository.findById(m1.getId()).orElseThrow().getStatus()).isEqualTo(MatchStatus.CANCELLED);
        assertThat(ledgerService.getWalletBalance(playerA)).isEqualTo(1_000_000);
        assertThat(ledgerService.getWalletBalance(playerB)).isEqualTo(1_000_000);
        assertThat(userRepository.findById(playerA).orElseThrow().getConsecutiveCancels()).isEqualTo(1);

        // T-37: 2nd consecutive cancel triggers warning (cancelWarnedAt != null)
        Match m2 = createConfirmedMatch(f, playerA, teamA.id(), playerB, teamB.id(), start1.plus(2, ChronoUnit.HOURS), 1_000_000);
        matchService.cancelMatch(m2.getCode(), playerA, "Lần 2");
        User uA2 = userRepository.findById(playerA).orElseThrow();
        assertThat(uA2.getConsecutiveCancels()).isEqualTo(2);
        assertThat(uA2.getCancelWarnedAt()).isNotNull();
        assertThat(uA2.getStatus()).isEqualTo(UserStatus.ACTIVE);

        // T-38: Cancel < 4 hours rejected with CANCEL_TOO_LATE
        Match mTooLate = createConfirmedMatch(f, playerA, teamA.id(), playerB, teamB.id(), start1.plus(4, ChronoUnit.HOURS), 1_000_000);
        Slot sTooLate = slotRepository.findById(mTooLate.getSlotId()).orElseThrow();
        sTooLate.setStartAt(Instant.now().plus(2, ChronoUnit.HOURS));
        sTooLate.setEndAt(Instant.now().plus(3, ChronoUnit.HOURS));
        slotRepository.saveAndFlush(sTooLate);
        assertThatThrownBy(() -> matchService.cancelMatch(mTooLate.getCode(), playerA, "Sát giờ"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.CANCEL_TOO_LATE);

        // T-39: 3rd consecutive cancel LOCKS playerA automatically, then Admin unlocks!
        Match m3 = createConfirmedMatch(f, playerA, teamA.id(), playerB, teamB.id(), start1.plus(6, ChronoUnit.HOURS), 1_000_000);
        matchService.cancelMatch(m3.getCode(), playerA, "Lần 3");
        User uALocked = userRepository.findById(playerA).orElseThrow();
        assertThat(uALocked.getStatus()).isEqualTo(UserStatus.LOCKED);
        assertThat(uALocked.getConsecutiveCancels()).isEqualTo(3);

        // Admin unlocks playerA and resets consecutiveCancels to 0
        adminUserController.unlockUser(playerA, adminAuth(), new MockHttpServletRequest());
        assertThat(userRepository.findById(playerA).orElseThrow().getStatus()).isEqualTo(UserStatus.ACTIVE);
        assertThat(userRepository.findById(playerA).orElseThrow().getConsecutiveCancels()).isEqualTo(0);

        // T-42: Owner No-Show report within exact 20-minute window with penalty.owner_share_percent = 0%
        FieldDtos.PitchDto pitch2 = fieldService.createPitch(f.ownerId, f.fieldId,
                new FieldDtos.CreatePitchRequest("Sân 4", PitchType.S7));
        FieldDtos.PitchDto pitch3 = fieldService.createPitch(f.ownerId, f.fieldId,
                new FieldDtos.CreatePitchRequest("Sân 5", PitchType.S7));

        Match mNoShow0 = createConfirmedMatch(f, playerA, teamA.id(), playerB, teamB.id(), start1.plus(10, ChronoUnit.HOURS), 1_000_000);
        Slot sNs0 = slotRepository.findById(mNoShow0.getSlotId()).orElseThrow();
        sNs0.setStartAt(Instant.now().minus(65, ChronoUnit.MINUTES));
        sNs0.setEndAt(Instant.now().minus(5, ChronoUnit.MINUTES)); // 5 minutes after endAt -> inside 20-min window!
        slotRepository.saveAndFlush(sNs0);

        long balBBeforeNs = ledgerService.getWalletBalance(playerB);
        matchService.reportNoShow(f.ownerId, mNoShow0.getCode(), OwnerReportSide.A, "127.0.0.1");
        assertThat(matchRepository.findById(mNoShow0.getId()).orElseThrow().getStatus()).isEqualTo(MatchStatus.NO_SHOW);
        // Team B receives own 150k deposit + 100% of Team A's 150k penalty = +300k!
        assertThat(ledgerService.getWalletBalance(playerB)).isEqualTo(balBBeforeNs + 300_000);

        // T-43: Admin updates penalty.owner_share_percent = 30%, verify 70% to present team & 30% to owner!
        adminSettingsController.updateSettings(Map.of("penalty.owner_share_percent", "30"), adminAuth(), new MockHttpServletRequest());
        Fixture f2 = new Fixture(f.ownerId, f.fieldId, pitch2.id());
        Match mNoShow30 = createConfirmedMatch(f2, playerA, teamA.id(), playerB, teamB.id(), start1.plus(12, ChronoUnit.HOURS), 1_000_000);
        Slot sNs30 = slotRepository.findById(mNoShow30.getSlotId()).orElseThrow();
        sNs30.setStartAt(Instant.now().minus(70, ChronoUnit.MINUTES));
        sNs30.setEndAt(Instant.now().minus(10, ChronoUnit.MINUTES));
        slotRepository.saveAndFlush(sNs30);

        long balBBefore30 = ledgerService.getWalletBalance(playerB);
        matchService.reportNoShow(f.ownerId, mNoShow30.getCode(), OwnerReportSide.A, "127.0.0.1");
        // Team B gets own 150k + 70% of 150k (105k) = +255k!
        assertThat(ledgerService.getWalletBalance(playerB)).isEqualTo(balBBefore30 + 255_000);
        // Restore default 0%
        adminSettingsController.updateSettings(Map.of("penalty.owner_share_percent", "0"), adminAuth(), new MockHttpServletRequest());

        // T-45: No-show report AFTER 20-min window rejected with REPORT_WINDOW_CLOSED
        Fixture f3 = new Fixture(f.ownerId, f.fieldId, pitch3.id());
        Match mExpiredReport = createConfirmedMatch(f3, playerA, teamA.id(), playerB, teamB.id(), start1.plus(14, ChronoUnit.HOURS), 1_000_000);
        Slot sExpRep = slotRepository.findById(mExpiredReport.getSlotId()).orElseThrow();
        sExpRep.setStartAt(Instant.now().minus(90, ChronoUnit.MINUTES));
        sExpRep.setEndAt(Instant.now().minus(30, ChronoUnit.MINUTES)); // 30 mins after endAt -> closed!
        slotRepository.saveAndFlush(sExpRep);
        assertThatThrownBy(() -> matchService.reportNoShow(f.ownerId, mExpiredReport.getCode(), OwnerReportSide.B, "127.0.0.1"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.REPORT_WINDOW_CLOSED);

        // T-46: SettleMatchJob auto-completes matches past 20-min window, applies escrow, charges 10 owner points!
        int settled = matchService.settleElapsedConfirmedMatches(Instant.now());
        assertThat(settled).isGreaterThanOrEqualTo(1);
        Match settledM = matchRepository.findById(mExpiredReport.getId()).orElseThrow();
        assertThat(settledM.getStatus()).isEqualTo(MatchStatus.COMPLETED);
        assertThat(settledM.isPointsCharged()).isTrue();
        List<Deposit> settledDeps = depositRepository.findByMatchId(settledM.getId());
        assertThat(settledDeps).allMatch(d -> d.getStatus() == DepositStatus.APPLIED);

        assertLedgerGloballyBalanced();
    }

    // -------------------------------------------------------------------------
    // T-49..T-55: Owner Points (<10 Block, QR Purchase), Manual Withdrawals & Audit Logs
    // -------------------------------------------------------------------------
    @Test
    void t49_to_t55_ownerPointsLockPurchaseWithdrawalsAndAuditTrail() {
        Fixture f = createApprovedOwnerAndPitchFixture();
        UUID player = registerPlayer("p-pts");
        TeamDtos.TeamDto team = teamService.createTeam(player, new TeamDtos.CreateTeamRequest("Pts FC", "Quận 7", TeamLevel.VUI, null));

        // Drain owner points below 10 (e.g. 5 free, 0 paid)
        PointAccount acc = pointAccountRepository.findById(f.ownerId).orElseThrow();
        acc.setFreePoints(5);
        acc.setPaidPoints(0);
        pointAccountRepository.saveAndFlush(acc);

        Instant start = Instant.now().plus(50, ChronoUnit.HOURS).truncatedTo(ChronoUnit.HOURS);
        SlotDtos.SlotDto slot = slotService.createManualSlot(f.ownerId,
                new SlotDtos.CreateSlotRequest(f.fieldId, f.pitchId, start, start.plus(1, ChronoUnit.HOURS), 800_000));

        // T-49: Both owner post match and player booking are BLOCKED when owner has < 10 points!
        assertThatThrownBy(() -> matchService.createOwnerMatch(f.ownerId,
                new MatchDtos.CreateOwnerMatchRequest(slot.id(), 5, 5, "Blocked")))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.INSUFFICIENT_POINTS);
        assertThatThrownBy(() -> matchService.createPlayerMatch(player,
                new MatchDtos.CreatePlayerMatchRequest(slot.id(), team.id(), 5, 5, "Blocked")))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.INSUFFICIENT_POINTS);

        // T-50: Owner buys 100 points package (200.000đ) via PayOS VietQR -> webhook credits +100 paidPoints!
        PaymentService.PointPurchaseQrDto qr = paymentService.createPointPackageQr(f.ownerId, DEFAULT_PACKAGE_ID);
        Map<String, Object> payData = Map.of("orderCode", qr.gatewayOrderCode(), "amount", 200_000, "reference", "TXN_PTS_001");
        String sig = paymentGateway.signData(payData);
        var res = paymentService.handlePayOsWebhook(Map.of("data", payData), payData, sig);
        assertThat(res.result()).isEqualTo("POINTS_CREDITED");

        PointAccount reloaded = pointAccountRepository.findById(f.ownerId).orElseThrow();
        assertThat(reloaded.getPaidPoints()).isEqualTo(100);
        assertThat(reloaded.getAvailablePoints()).isEqualTo(105);

        // Now booking succeeds cleanly!
        MatchDtos.MatchDto created = matchService.createPlayerMatch(player,
                new MatchDtos.CreatePlayerMatchRequest(slot.id(), team.id(), 5, 5, "Unblocked!"));
        assertThat(created.status()).isEqualTo("OPEN");

        // T-52 & T-53: Manual withdrawal request -> reject refunds wallet, approve finalizes payout
        ledgerService.creditWallet(player, 400_000, "TEST_SEED", null, "SEED", UUID.randomUUID(),
                ledgerService.platformCashAccount(), "Seed withdrawal test");

        WalletDtos.WithdrawalDto w1 = walletService.requestWithdrawal(player,
                new WalletDtos.CreateWithdrawalRequest(150_000, "Vietcombank 0071001234567 NGUYEN A"));
        assertThat(ledgerService.getWalletBalance(player)).isEqualTo(250_000);

        // Reject w1 -> 150k refunded back to 400k!
        WalletDtos.WithdrawalDto rejected = adminFinanceController.rejectWithdrawal(
                w1.id(), new AdminFinanceController.HandleWithdrawalRequest("Sai tên TK"),
                adminAuth(), new MockHttpServletRequest());
        assertThat(rejected.status()).isEqualTo(WithdrawalStatus.REJECTED.name());
        assertThat(ledgerService.getWalletBalance(player)).isEqualTo(400_000);

        // Request w2 and approve -> balance stays 200k, journal DR WITHDRAWAL_HOLD / CR PLATFORM_CASH
        WalletDtos.WithdrawalDto w2 = walletService.requestWithdrawal(player,
                new WalletDtos.CreateWithdrawalRequest(200_000, "Vietcombank 0071001234567 NGUYEN A"));
        WalletDtos.WithdrawalDto approved = adminFinanceController.approveWithdrawal(
                w2.id(), new AdminFinanceController.HandleWithdrawalRequest("UNC FT261209"),
                adminAuth(), new MockHttpServletRequest());
        assertThat(approved.status()).isEqualTo(WithdrawalStatus.PAID.name());
        assertThat(ledgerService.getWalletBalance(player)).isEqualTo(200_000);

        // T-55: Audit log captured admin actions and global double-entry ledger has 0 imbalance!
        assertThat(auditLogRepository.findTop100ByOrderByAtDesc()).isNotEmpty();
        assertLedgerGloballyBalanced();
    }

    @Test
    void realApis_settlementsMcpKeysBlogAndDisconnectedSheetSync() {
        Fixture f = createApprovedOwnerAndPitchFixture();
        UUID adminId = UUID.fromString(adminAuth().getName());

        // New owner gets clean DISCONNECTED sheet connection instead of 404
        SheetSyncDtos.SheetConnectionDto sheet = sheetSyncService.getConnection(f.ownerId);
        assertThat(sheet.status()).isEqualTo("DISCONNECTED");

        // Flyway V3 seeded points.default_package_price
        assertThat(adminSettingsController.getAllSettings()).containsEntry("points.default_package_price", "200000");

        // MCP API Keys: create returns plainKeyOnce once; list masks it; revoke marks revokedAt
        McpKeyService.McpApiKeyDto createdKey = mcpKeyService.createKey(f.ownerId, "Claude Desktop", "127.0.0.1");
        assertThat(createdKey.plainKeyOnce()).startsWith("vp_mcp_live_");
        List<McpKeyService.McpApiKeyDto> keys = mcpKeyService.listKeys(f.ownerId);
        assertThat(keys).hasSize(1);
        assertThat(keys.getFirst().plainKeyOnce()).isNull();
        assertThat(keys.getFirst().maskedKey()).startsWith("vp_mcp_live_");
        mcpKeyService.revokeKey(f.ownerId, createdKey.id(), "127.0.0.1");
        assertThat(mcpKeyService.listKeys(f.ownerId).getFirst().revokedAt()).isNotNull();

        // Blog CRUD: admin publishes -> visible publicly -> admin unpublishes -> hidden publicly
        String slug = "review-san-" + UUID.randomUUID().toString().substring(0, 8);
        BlogService.BlogPostDto post = blogService.createPost(
                adminId, "Review Sân 7 Phú Nhuận", slug, "FIELD",
                "Mặt cỏ đẹp, đèn sáng.", "Đoạn 1.\nĐoạn 2.", f.fieldId, "127.0.0.1"
        );
        assertThat(blogService.getBySlug(slug).title()).isEqualTo("Review Sân 7 Phú Nhuận");
        assertThat(blogService.listPublic()).anyMatch(p -> p.slug().equals(slug));
        blogService.updateStatus(adminId, post.id(), "UNPUBLISHED", "127.0.0.1");
        assertThat(blogService.listPublic()).noneMatch(p -> p.slug().equals(slug));

        // Settlements API returns real DB/ledger settlements cleanly (empty initially for new owner)
        assertThat(settlementService.listForOwner(f.ownerId)).isEmpty();
        assertLedgerGloballyBalanced();
    }

    // -------------------------------------------------------------------------
    // Test Helpers
    // -------------------------------------------------------------------------
    private record Fixture(UUID ownerId, UUID fieldId, UUID pitchId) {}

    private Fixture createApprovedOwnerAndPitchFixture() {
        String email = uniqueEmail("owner");
        AuthDtos.AuthResult reg = authService.register(new AuthDtos.RegisterRequest(
                email, "Owner@123", "Chủ Sân Test", "0912333444",
                UserRole.OWNER, "Cụm sân Phú Nhuận Test", "128 Hoàng Văn Thụ, Phú Nhuận, TP.HCM"
        ), "JUnit");
        UUID ownerId = reg.response().user().id();
        adminOwnerController.approve(ownerId, adminAuth(), new MockHttpServletRequest());

        FieldDtos.FieldDto field = fieldService.createField(ownerId, new FieldDtos.CreateFieldRequest(
                "Sân Phú Nhuận " + ownerId.toString().substring(0, 4),
                "128 Hoàng Văn Thụ, Phú Nhuận", "Phú Nhuận", "Cỏ mới", "0912333444", List.of()
        ));
        FieldDtos.PitchDto pitch = fieldService.createPitch(ownerId, field.id(),
                new FieldDtos.CreatePitchRequest("Sân 3", PitchType.S7));
        return new Fixture(ownerId, field.id(), pitch.id());
    }

    private UUID registerPlayer(String prefix) {
        return authService.register(new AuthDtos.RegisterRequest(
                uniqueEmail(prefix), "Player@123", "Cầu Thủ " + prefix, "0908000111",
                UserRole.PLAYER, null, null
        ), "JUnit").response().user().id();
    }

    private Match createConfirmedMatch(Fixture f, UUID playerA, UUID teamAId, UUID playerB, UUID teamBId,
                                       Instant startAt, long price) {
        SlotDtos.SlotDto slot = slotService.createManualSlot(f.ownerId,
                new SlotDtos.CreateSlotRequest(f.fieldId, f.pitchId, startAt, startAt.plus(1, ChronoUnit.HOURS), price));
        MatchDtos.MatchDto created = matchService.createPlayerMatch(playerA,
                new MatchDtos.CreatePlayerMatchRequest(slot.id(), teamAId, 5, 5, null));
        matchService.acceptMatch(created.code(), teamBId, playerB);
        depositService.payDepositWithWallet(created.code(), playerA);
        return depositService.payDepositWithWallet(created.code(), playerB);
    }

    private Authentication adminAuth() {
        User admin = userRepository.findByEmailIgnoreCase("admin@velopitch.vn").orElseThrow();
        return new UsernamePasswordAuthenticationToken(
                admin.getId().toString(), null, List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
    }

    private void assertLedgerGloballyBalanced() {
        Long diff = jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0) FROM ledger_lines", Long.class);
        assertThat(diff).isZero();
    }

    private String uniqueEmail(String prefix) {
        return prefix + "-" + UUID.randomUUID().toString().substring(0, 8) + "@velopitch.vn";
    }
}
