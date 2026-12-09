package com.velopitch.match.service;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.common.service.AuditLogService;
import com.velopitch.common.service.DistributedLockHelper;
import com.velopitch.common.service.SystemSettingService;
import com.velopitch.deposit.domain.Deposit;
import com.velopitch.deposit.domain.DepositStatus;
import com.velopitch.deposit.repo.DepositRepository;
import com.velopitch.field.domain.Field;
import com.velopitch.field.domain.Pitch;
import com.velopitch.field.domain.PitchType;
import com.velopitch.field.repo.FieldRepository;
import com.velopitch.field.repo.PitchRepository;
import com.velopitch.field.service.FieldService;
import com.velopitch.identity.domain.User;
import com.velopitch.identity.domain.UserStatus;
import com.velopitch.identity.repo.RefreshTokenRepository;
import com.velopitch.identity.repo.UserRepository;
import com.velopitch.match.domain.*;
import com.velopitch.match.repo.MatchEventRepository;
import com.velopitch.match.repo.MatchRepository;
import com.velopitch.match.web.MatchDtos;
import com.velopitch.notification.service.NotificationService;
import com.velopitch.points.service.PointsService;
import com.velopitch.slot.domain.Slot;
import com.velopitch.slot.domain.SlotStatus;
import com.velopitch.slot.repo.SlotRepository;
import com.velopitch.slot.service.SlotService;
import com.velopitch.team.domain.Team;
import com.velopitch.team.repo.TeamRepository;
import com.velopitch.wallet.service.LedgerService;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
@RequiredArgsConstructor
public class MatchService {

    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final MatchRepository matchRepository;
    private final MatchEventRepository matchEventRepository;
    private final SlotRepository slotRepository;
    private final PitchRepository pitchRepository;
    private final FieldRepository fieldRepository;
    private final TeamRepository teamRepository;
    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final DepositRepository depositRepository;
    private final FieldService fieldService;
    private final PointsService pointsService;
    private final LedgerService ledgerService;
    private final NotificationService notificationService;
    private final SystemSettingService settingService;
    private final AuditLogService auditLogService;
    private final DistributedLockHelper lockHelper;
    private final TransactionTemplate transactionTemplate;

    @Transactional(readOnly = true)
    public List<MatchDtos.MatchDto> listMatches(String district,
                                                PitchType pitchType,
                                                String date,
                                                String timeSlot,
                                                Long maxPrice,
                                                String split,
                                                MatchStatus status,
                                                String search,
                                                UUID viewerUserId) {
        List<Match> base = status != null
                ? matchRepository.findByStatusOrderByCreatedAtDesc(status)
                : matchRepository.findAllByOrderByCreatedAtDesc();

        LocalDate todayVn = LocalDate.now(SlotService.VN_ZONE);

        return base.stream()
                .map(m -> toDto(m, viewerUserId))
                .filter(dto -> district == null || district.isBlank() || dto.district().equalsIgnoreCase(district.trim()))
                .filter(dto -> pitchType == null || dto.pitchType().equals(pitchType.name()))
                .filter(dto -> maxPrice == null || dto.totalPrice() <= maxPrice)
                .filter(dto -> split == null || split.isBlank() || (dto.splitA() + "-" + dto.splitB()).equals(split.trim()))
                .filter(dto -> {
                    if (date == null || date.isBlank()) return true;
                    LocalDate matchDate = dto.startAt().atZone(SlotService.VN_ZONE).toLocalDate();
                    if ("TODAY".equalsIgnoreCase(date)) return matchDate.equals(todayVn);
                    if ("TOMORROW".equalsIgnoreCase(date)) return matchDate.equals(todayVn.plusDays(1));
                    if ("WEEKEND".equalsIgnoreCase(date)) {
                        int dow = matchDate.getDayOfWeek().getValue();
                        return dow == 6 || dow == 7;
                    }
                    return matchDate.toString().equals(date.trim());
                })
                .filter(dto -> {
                    if (timeSlot == null || timeSlot.isBlank()) return true;
                    int hr = dto.startAt().atZone(SlotService.VN_ZONE).getHour();
                    if ("MORNING".equalsIgnoreCase(timeSlot)) return hr < 12;
                    if ("AFTERNOON".equalsIgnoreCase(timeSlot)) return hr >= 12 && hr < 18;
                    if ("EVENING".equalsIgnoreCase(timeSlot)) return hr >= 18;
                    return true;
                })
                .filter(dto -> {
                    if (search == null || search.isBlank()) return true;
                    String q = search.trim().toLowerCase();
                    return dto.code().toLowerCase().contains(q)
                            || dto.fieldName().toLowerCase().contains(q)
                            || dto.district().toLowerCase().contains(q)
                            || (dto.teamA() != null && dto.teamA().name().toLowerCase().contains(q));
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public MatchDtos.MatchDto getMatchByCode(String code, UUID viewerUserId) {
        Match match = matchRepository.findByCodeIgnoreCase(code)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        return toDto(match, viewerUserId);
    }

    @Transactional(readOnly = true)
    public List<MatchDtos.MatchDto> listMyMatches(UUID userId) {
        List<Team> myTeams = teamRepository.findByOwnerUserIdAndActiveTrueOrderByCreatedAtDesc(userId);
        Set<UUID> myTeamIds = new HashSet<>();
        myTeams.forEach(t -> myTeamIds.add(t.getId()));

        return matchRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(m -> m.getCreatedByUserId().equals(userId)
                        || (m.getTeamAId() != null && myTeamIds.contains(m.getTeamAId()))
                        || (m.getTeamBId() != null && myTeamIds.contains(m.getTeamBId())))
                .map(m -> toDto(m, userId))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<MatchDtos.MatchDto> listOwnerMatches(UUID ownerUserId) {
        List<Field> fields = fieldRepository.findByOwnerUserIdOrderByCreatedAtDesc(ownerUserId);
        List<UUID> pitchIds = fields.stream()
                .flatMap(f -> pitchRepository.findByFieldIdOrderByNameAsc(f.getId()).stream())
                .map(Pitch::getId)
                .toList();
        if (pitchIds.isEmpty()) return List.of();
        List<UUID> slotIds = slotRepository.findByPitchIdInOrderByStartAtAsc(pitchIds).stream()
                .map(Slot::getId)
                .toList();
        if (slotIds.isEmpty()) return List.of();

        return matchRepository.findBySlotIdInOrderByCreatedAtDesc(slotIds).stream()
                .map(m -> toDto(m, ownerUserId))
                .toList();
    }

    /**
     * Player creates a new OPEN match on an available slot (Redisson lock + SELECT FOR UPDATE).
     */
    public MatchDtos.MatchDto createPlayerMatch(UUID userId, MatchDtos.CreatePlayerMatchRequest req) {
        validateSplit(req.splitA(), req.splitB());
        return lockHelper.executeWithLock("slot:" + req.slotId(), ErrorCode.SLOT_NOT_AVAILABLE, () ->
                transactionTemplate.execute(status -> {
                    User user = requireActiveUser(userId);
                    Team team = teamRepository.findById(req.teamId())
                            .filter(Team::isActive)
                            .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Không tìm thấy đội bóng."));
                    if (!team.getOwnerUserId().equals(user.getId())) {
                        throw new BusinessException(ErrorCode.FORBIDDEN, "Bạn không phải đội trưởng đội này.");
                    }

                    Slot slot = slotRepository.findByIdForUpdate(req.slotId())
                            .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Không tìm thấy slot."));
                    ensureSlotBookable(slot);

                    UUID ownerUserId = resolveOwnerUserId(slot);
                    // Business rule Sprint 4: Block booking when pitch owner has < 10 available points
                    pointsService.ensureEnoughPointsForMatch(ownerUserId);

                    Match match = createMatchEntity(slot, userId, MatchCreatedByType.PLAYER,
                            team.getId(), req.splitA(), req.splitB(), req.note(), 0);
                    return toDto(match, userId);
                })
        );
    }

    /**
     * Pitch owner posts a new OPEN match directly from an empty slot.
     */
    public MatchDtos.MatchDto createOwnerMatch(UUID ownerUserId, MatchDtos.CreateOwnerMatchRequest req) {
        validateSplit(req.splitA(), req.splitB());
        return lockHelper.executeWithLock("slot:" + req.slotId(), ErrorCode.SLOT_NOT_AVAILABLE, () ->
                transactionTemplate.execute(status -> {
                    fieldService.ensureOwnerApproved(ownerUserId);
                    Slot slot = slotRepository.findByIdForUpdate(req.slotId())
                            .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Không tìm thấy slot."));
                    UUID fieldOwner = resolveOwnerUserId(slot);
                    if (!ownerUserId.equals(fieldOwner)) {
                        throw new BusinessException(ErrorCode.FORBIDDEN);
                    }
                    ensureSlotBookable(slot);
                    pointsService.ensureEnoughPointsForMatch(ownerUserId);

                    Match match = createMatchEntity(slot, ownerUserId, MatchCreatedByType.OWNER,
                            null, req.splitA(), req.splitB(), req.note(), 0);

                    PointsService.ReserveOutcome reserved = pointsService.reservePointsForMatch(
                            ownerUserId, match.getId(), match.getCode());
                    match.setPointsReserved(reserved.pointsReserved());
                    matchRepository.save(match);
                    return toDto(match, ownerUserId);
                })
        );
    }

    /**
     * Team B (or first team for owner-posted match) accepts an OPEN match.
     * Protected against race conditions by Redisson distributed lock + PostgreSQL SELECT ... FOR UPDATE.
     */
    public MatchDtos.MatchDto acceptMatch(String idOrCode, UUID teamId, UUID userId) {
        String lockKey = "match:" + idOrCode.trim().toUpperCase();
        return lockHelper.executeWithLock(lockKey, ErrorCode.MATCH_ALREADY_TAKEN, () ->
                transactionTemplate.execute(status -> {
                    requireActiveUser(userId);
                    Team team = teamRepository.findById(teamId)
                            .filter(Team::isActive)
                            .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Không tìm thấy đội bóng."));
                    if (!team.getOwnerUserId().equals(userId)) {
                        throw new BusinessException(ErrorCode.FORBIDDEN, "Bạn không phải đội trưởng đội này.");
                    }

                    Match match = findMatchForUpdate(idOrCode);
                    if (match.getStatus() != MatchStatus.OPEN) {
                        throw new BusinessException(
                                match.getStatus() == MatchStatus.MATCHED || match.getStatus() == MatchStatus.CONFIRMED
                                        ? ErrorCode.MATCH_ALREADY_TAKEN
                                        : ErrorCode.MATCH_NOT_OPEN
                        );
                    }

                    Instant now = Instant.now();
                    if (match.getOpenExpiresAt().isBefore(now)) {
                        throw new BusinessException(ErrorCode.MATCH_NOT_OPEN, "Kèo này đã quá hạn tìm đối.");
                    }

                    Slot slot = slotRepository.findByIdForUpdate(match.getSlotId())
                            .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));

                    // Owner-created match with no Team A yet -> first player becomes Team A
                    if (match.getTeamAId() == null) {
                        match.setTeamAId(team.getId());
                        matchRepository.save(match);
                        recordEvent(match.getId(), "TEAM_A_JOINED", userId, Map.of("teamAId", team.getId().toString()));
                        return toDto(match, userId);
                    }

                    if (match.getTeamAId().equals(team.getId())) {
                        throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Không thể tự nhận kèo của chính đội mình.");
                    }
                    Team teamA = teamRepository.findById(match.getTeamAId())
                            .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
                    if (teamA.getOwnerUserId().equals(userId)) {
                        throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Không thể tự nhận kèo do tài khoản của bạn tạo.");
                    }

                    int payWindowMinutes = settingService.getInt("match.pay_window_minutes", 15);
                    Instant deadline = now.plus(payWindowMinutes, ChronoUnit.MINUTES);

                    match.setTeamBId(team.getId());
                    match.setStatus(MatchStatus.MATCHED);
                    match.setPayDeadlineAt(deadline);
                    matchRepository.save(match);

                    slot.setStatus(SlotStatus.HELD);
                    slot.setMatchId(match.getId());
                    slotRepository.save(slot);

                    createWaitingDeposit(match, teamA.getId(), teamA.getOwnerUserId());
                    createWaitingDeposit(match, team.getId(), userId);

                    recordEvent(match.getId(), "ACCEPTED", userId, Map.of(
                            "teamBId", team.getId().toString(),
                            "payDeadlineAt", deadline.toString()
                    ));

                    notificationService.send(
                            teamA.getOwnerUserId(),
                            "MATCH_ACCEPTED",
                            "Đội " + team.getName() + " đã nhận kèo " + match.getCode(),
                            "Hai đội có " + payWindowMinutes + " phút để hoàn tất cọc 15% qua VietQR hoặc Ví.",
                            "/keo/" + match.getCode() + "/coc"
                    );
                    notificationService.send(
                            userId,
                            "MATCH_ACCEPTED",
                            "Nhận kèo " + match.getCode() + " thành công!",
                            "Hãy hoàn tất cọc 15% trong vòng " + payWindowMinutes + " phút để chốt lịch sân.",
                            "/keo/" + match.getCode() + "/coc"
                    );

                    return toDto(match, userId);
                })
        );
    }

    /**
     * Creator withdraws an OPEN match before anyone accepts it.
     */
    @Transactional
    public void withdrawOpenMatch(String idOrCode, UUID userId) {
        Match match = findMatchForUpdate(idOrCode);
        if (match.getStatus() != MatchStatus.OPEN) {
            throw new BusinessException(ErrorCode.MATCH_NOT_OPEN, "Chỉ có thể gỡ kèo đang ở trạng thái Đang tìm đối (OPEN).");
        }
        Slot slot = slotRepository.findByIdForUpdate(match.getSlotId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        UUID fieldOwner = resolveOwnerUserId(slot);
        if (!match.getCreatedByUserId().equals(userId) && !userId.equals(fieldOwner)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }

        if (match.getPointsReserved() > 0 && fieldOwner != null) {
            pointsService.releaseReservedPoints(fieldOwner, match.getId(), match.getCode(), match.getPointsReserved());
            match.setPointsReserved(0);
        }

        match.setStatus(MatchStatus.CANCELLED);
        match.setCancelReason("Người tạo tự gỡ kèo");
        matchRepository.save(match);

        slot.setStatus(SlotStatus.OPEN);
        slot.setMatchId(null);
        slotRepository.save(slot);

        recordEvent(match.getId(), "WITHDRAWN", userId, Map.of());
    }

    /**
     * Sprint 4: Valid match cancellation (>= 4 hours before kickoff).
     * Refunds 100% of both deposits to wallets, frees slot, releases owner points,
     * and applies consecutive cancel discipline (warn at 2, auto-lock at 3).
     */
    @Transactional
    public MatchDtos.MatchDto cancelMatch(String code, UUID userId, String reason) {
        Match match = findMatchForUpdate(code);
        Slot slot = slotRepository.findByIdForUpdate(match.getSlotId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));

        if (match.getStatus() == MatchStatus.OPEN) {
            withdrawOpenMatch(code, userId);
            return toDto(match, userId);
        }

        if (match.getStatus() != MatchStatus.CONFIRMED) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Chỉ có thể hủy kèo ở trạng thái Đang tìm đối hoặc Đã chốt.");
        }

        Team teamA = match.getTeamAId() != null ? teamRepository.findById(match.getTeamAId()).orElse(null) : null;
        Team teamB = match.getTeamBId() != null ? teamRepository.findById(match.getTeamBId()).orElse(null) : null;

        boolean isA = teamA != null && teamA.getOwnerUserId().equals(userId);
        boolean isB = teamB != null && teamB.getOwnerUserId().equals(userId);
        if (!isA && !isB) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Chỉ đội trưởng Đội A hoặc Đội B mới có quyền hủy kèo.");
        }

        int cutoffHours = settingService.getInt("match.cancel_cutoff_hours", 4);
        Instant now = Instant.now();
        Instant latestCancelAt = slot.getStartAt().minus(cutoffHours, ChronoUnit.HOURS);
        if (now.isAfter(latestCancelAt)) {
            throw new BusinessException(
                    ErrorCode.CANCEL_TOO_LATE,
                    "Không thể hủy kèo trong vòng " + cutoffHours + " giờ trước giờ bóng lăn."
            );
        }

        // Refund 100% of PAID deposits back to both teams' wallets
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
                        "Hoàn 100% tiền cọc do hủy kèo " + match.getCode() + " trước " + cutoffHours + " giờ"
                );
                lockedDep.setStatus(DepositStatus.REFUNDED);
                depositRepository.save(lockedDep);
            }
        }

        // Release owner reserved points and re-open slot
        UUID ownerUserId = resolveOwnerUserId(slot);
        if (match.getPointsReserved() > 0 && ownerUserId != null) {
            pointsService.releaseReservedPoints(ownerUserId, match.getId(), match.getCode(), match.getPointsReserved());
            match.setPointsReserved(0);
        }
        slot.setStatus(SlotStatus.OPEN);
        slot.setMatchId(null);
        slotRepository.save(slot);

        match.setStatus(MatchStatus.CANCELLED);
        match.setCancelledByTeamId(isA ? teamA.getId() : teamB.getId());
        match.setCancelReason(reason != null && !reason.isBlank() ? reason.trim() : "Hủy kèo hợp lệ trước giờ đá");
        matchRepository.save(match);

        // Apply consecutive cancel discipline on cancelling captain (warn@2, lock@3)
        applyCancelDiscipline(userId, "Hủy kèo liên tiếp lần thứ 3");

        // Notify opponent
        UUID opponentUserId = isA ? (teamB != null ? teamB.getOwnerUserId() : null) : (teamA != null ? teamA.getOwnerUserId() : null);
        notificationService.send(
                opponentUserId,
                "MATCH_CANCELLED",
                "Đối thủ đã hủy kèo " + match.getCode(),
                "Kèo bị hủy trước " + cutoffHours + " giờ. Tiền cọc của đội bạn đã được hoàn 100% về Ví VeloPitch.",
                "/vi"
        );

        recordEvent(match.getId(), "CANCELLED", userId, Map.of("reason", match.getCancelReason()));
        return toDto(match, userId);
    }

    /**
     * Sprint 4: Pitch owner reports no-show within exact 20-minute window after match endAt.
     * Applies configurable `penalty.owner_share_percent` (default 0% => 100% penalty to present team).
     */
    @Transactional
    public MatchDtos.MatchDto reportNoShow(UUID ownerUserId, String code, OwnerReportSide side, String ip) {
        Match match = findMatchForUpdate(code);
        Slot slot = slotRepository.findByIdForUpdate(match.getSlotId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        UUID fieldOwner = resolveOwnerUserId(slot);
        if (!ownerUserId.equals(fieldOwner)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        if (match.getStatus() != MatchStatus.CONFIRMED) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Chỉ báo vắng được với trận ở trạng thái Đã chốt kèo.");
        }

        int reportWindowMinutes = settingService.getInt("match.noshow_report_minutes", 20);
        Instant now = Instant.now();
        Instant windowEnd = slot.getEndAt().plus(reportWindowMinutes, ChronoUnit.MINUTES);
        if (now.isBefore(slot.getEndAt()) || now.isAfter(windowEnd)) {
            throw new BusinessException(
                    ErrorCode.REPORT_WINDOW_CLOSED,
                    "Chỉ được báo đội vắng trong đúng " + reportWindowMinutes + " phút sau giờ kết thúc trận."
            );
        }

        List<Deposit> deposits = depositRepository.findByMatchId(match.getId());
        Deposit depA = deposits.stream().filter(d -> d.getTeamId().equals(match.getTeamAId())).findFirst()
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Thiếu bản ghi cọc Đội A."));
        Deposit depB = deposits.stream().filter(d -> d.getTeamId().equals(match.getTeamBId())).findFirst()
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Thiếu bản ghi cọc Đội B."));

        var escrowAcc = ledgerService.escrowAccount(match.getId(), match.getCode());
        var ownerPayableAcc = ledgerService.ownerPayableAccount(ownerUserId);

        if (side == OwnerReportSide.BOTH) {
            long totalForfeited = depA.getAmount() + depB.getAmount();
            depA.setStatus(DepositStatus.FORFEITED);
            depB.setStatus(DepositStatus.FORFEITED);
            depositRepository.save(depA);
            depositRepository.save(depB);

            ledgerService.postJournal(
                    "NO_SHOW_BOTH_SETTLEMENT",
                    match.getId(),
                    "MATCH",
                    match.getId(),
                    "Cả hai đội vắng mặt trận " + match.getCode() + " – chuyển cọc cho chủ sân",
                    List.of(
                            LedgerService.LineSpec.debit(escrowAcc, totalForfeited),
                            LedgerService.LineSpec.credit(ownerPayableAcc, totalForfeited)
                    )
            );
            applyCancelDiscipline(depA.getUserId(), "Vắng mặt không báo trước trận " + match.getCode());
            applyCancelDiscipline(depB.getUserId(), "Vắng mặt không báo trước trận " + match.getCode());
        } else {
            Deposit absentDep = side == OwnerReportSide.A ? depA : depB;
            Deposit presentDep = side == OwnerReportSide.A ? depB : depA;

            absentDep.setStatus(DepositStatus.FORFEITED);
            presentDep.setStatus(DepositStatus.REFUNDED);
            depositRepository.save(absentDep);
            depositRepository.save(presentDep);

            // 1. Refund present team's own deposit 100%
            ledgerService.creditWallet(
                    presentDep.getUserId(),
                    presentDep.getAmount(),
                    "DEPOSIT_REFUND",
                    match.getId(),
                    "DEPOSIT",
                    presentDep.getId(),
                    escrowAcc,
                    "Hoàn 100% tiền cọc do đối thủ vắng mặt trận " + match.getCode()
            );

            // 2. Split absent team's forfeited deposit according to penalty.owner_share_percent (default 0%)
            int ownerSharePercent = Math.max(0, Math.min(100, settingService.getInt("penalty.owner_share_percent", 0)));
            long forfeited = absentDep.getAmount();
            long ownerShare = Math.round((forfeited * ownerSharePercent) / 100.0);
            long presentCompensation = forfeited - ownerShare;

            if (presentCompensation > 0) {
                ledgerService.creditWallet(
                        presentDep.getUserId(),
                        presentCompensation,
                        "PENALTY_COMPENSATION",
                        match.getId(),
                        "MATCH",
                        match.getId(),
                        escrowAcc,
                        "Bồi thường từ cọc phạt đội vắng mặt trận " + match.getCode()
                );
            }
            if (ownerShare > 0) {
                ledgerService.postJournal(
                        "PENALTY_OWNER_SHARE",
                        match.getId(),
                        "MATCH",
                        match.getId(),
                        "Chia " + ownerSharePercent + "% cọc phạt cho chủ sân trận " + match.getCode(),
                        List.of(
                                LedgerService.LineSpec.debit(escrowAcc, ownerShare),
                                LedgerService.LineSpec.credit(ownerPayableAcc, ownerShare)
                        )
                );
            }

            applyCancelDiscipline(absentDep.getUserId(), "Vắng mặt không đến sân trận " + match.getCode());
            resetConsecutiveCancels(presentDep.getUserId());

            notificationService.send(
                    presentDep.getUserId(),
                    "WALLET_CREDIT",
                    "Hoàn cọc & bồi thường trận " + match.getCode(),
                    "Đối thủ vắng mặt. Bạn đã được hoàn cọc và bồi thường " + presentCompensation + "đ vào Ví VeloPitch.",
                    "/vi"
            );
            notificationService.send(
                    absentDep.getUserId(),
                    "NO_SHOW_PENALTY",
                    "Chủ sân báo đội bạn vắng mặt trận " + match.getCode(),
                    "Tiền cọc " + forfeited + "đ đã bị trừ theo quy định và ghi nhận 1 lần vi phạm kỷ luật.",
                    "/keo/" + match.getCode()
            );
        }

        // Release reserved owner points since match did not complete
        if (match.getPointsReserved() > 0) {
            pointsService.releaseReservedPoints(ownerUserId, match.getId(), match.getCode(), match.getPointsReserved());
            match.setPointsReserved(0);
        }

        match.setStatus(MatchStatus.NO_SHOW);
        match.setOwnerReport(side);
        match.setOwnerReportedAt(now);
        matchRepository.save(match);

        recordEvent(match.getId(), "NO_SHOW_REPORTED", ownerUserId, Map.of("side", side.name()));
        auditLogService.record(ownerUserId, "OWNER_REPORT_NO_SHOW", "MATCH", match.getCode(),
                Map.of("status", "CONFIRMED"), Map.of("status", "NO_SHOW", "ownerReport", side.name()), ip);

        return toDto(match, ownerUserId);
    }

    /**
     * Completes a CONFIRMED match (called by owner confirm or automatically by SettleMatchJob after 20-min window).
     */
    @Transactional
    public MatchDtos.MatchDto completeMatch(UUID matchId, UUID actorUserId) {
        Match match = matchRepository.findByIdForUpdate(matchId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (match.getStatus() != MatchStatus.CONFIRMED) {
            return toDto(match, actorUserId);
        }

        Slot slot = slotRepository.findByIdForUpdate(match.getSlotId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        UUID ownerUserId = resolveOwnerUserId(slot);
        if (actorUserId != null && !actorUserId.equals(ownerUserId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }

        List<Deposit> deposits = depositRepository.findByMatchId(match.getId());
        long totalEscrow = 0;
        for (Deposit dep : deposits) {
            Deposit lockedDep = depositRepository.findByIdForUpdate(dep.getId()).orElse(dep);
            if (lockedDep.getStatus() == DepositStatus.PAID) {
                totalEscrow += lockedDep.getAmount();
                lockedDep.setStatus(DepositStatus.APPLIED);
                depositRepository.save(lockedDep);
                resetConsecutiveCancels(lockedDep.getUserId());
            }
        }

        if (totalEscrow > 0 && ownerUserId != null) {
            ledgerService.postJournal(
                    "MATCH_COMPLETED_SETTLEMENT",
                    match.getId(),
                    "MATCH",
                    match.getId(),
                    "Quyết toán tiền cọc 2 đội về chủ sân cho trận hoàn thành " + match.getCode(),
                    List.of(
                            LedgerService.LineSpec.debit(ledgerService.escrowAccount(match.getId(), match.getCode()), totalEscrow),
                            LedgerService.LineSpec.credit(ledgerService.ownerPayableAccount(ownerUserId), totalEscrow)
                    )
            );
        }

        // Charge reserved 10 owner points on COMPLETED
        if (match.getPointsReserved() > 0 && !match.isPointsCharged() && ownerUserId != null) {
            pointsService.chargeReservedPoints(ownerUserId, match.getId(), match.getCode(), match.getPointsReserved());
            match.setPointsCharged(true);
        }

        match.setStatus(MatchStatus.COMPLETED);
        matchRepository.save(match);
        recordEvent(match.getId(), "COMPLETED", actorUserId, Map.of("totalEscrowApplied", totalEscrow));
        return toDto(match, actorUserId);
    }

    @Transactional
    public MatchDtos.MatchDto completeMatchByCode(String code, UUID ownerUserId) {
        Match match = matchRepository.findByCodeIgnoreCase(code)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        return completeMatch(match.getId(), ownerUserId);
    }

    /**
     * Executed periodically by ExpireOpenMatchesJob: expires OPEN matches with < 4h until kickoff.
     */
    @Transactional
    public int expireStaleOpenMatches(Instant now) {
        List<Match> stale = matchRepository.findByStatusAndOpenExpiresAtBefore(MatchStatus.OPEN, now);
        int count = 0;
        for (Match candidate : stale) {
            Match match = matchRepository.findByIdForUpdate(candidate.getId()).orElse(null);
            if (match == null || match.getStatus() != MatchStatus.OPEN) continue;

            Slot slot = slotRepository.findByIdForUpdate(match.getSlotId()).orElse(null);
            if (slot != null) {
                UUID ownerUserId = resolveOwnerUserId(slot);
                if (match.getPointsReserved() > 0 && ownerUserId != null) {
                    pointsService.releaseReservedPoints(ownerUserId, match.getId(), match.getCode(), match.getPointsReserved());
                    match.setPointsReserved(0);
                }
                if (match.getId().equals(slot.getMatchId())) {
                    slot.setMatchId(null);
                    slotRepository.save(slot);
                }
            }

            match.setStatus(MatchStatus.EXPIRED);
            matchRepository.save(match);
            recordEvent(match.getId(), "EXPIRED_OPEN", null, Map.of("at", now.toString()));
            count++;
        }
        return count;
    }

    /**
     * Executed every minute by SettleMatchJob: settles CONFIRMED matches whose 20-minute no-show window ended.
     */
    @Transactional
    public int settleElapsedConfirmedMatches(Instant now) {
        int reportWindowMinutes = settingService.getInt("match.noshow_report_minutes", 20);
        Instant cutoffEndAt = now.minus(reportWindowMinutes, ChronoUnit.MINUTES);
        List<Match> ready = matchRepository.findConfirmedMatchesEndedBefore(cutoffEndAt);
        int count = 0;
        for (Match m : ready) {
            completeMatch(m.getId(), null);
            count++;
        }
        return count;
    }

    private void applyCancelDiscipline(UUID userId, String lockReason) {
        User user = userRepository.findById(userId).orElse(null);
        if (user == null) return;
        int warnAt = settingService.getInt("cancel.warn_at", 2);
        int lockAt = settingService.getInt("cancel.lock_at", 3);

        int next = user.getConsecutiveCancels() + 1;
        user.setConsecutiveCancels(next);
        if (next >= lockAt) {
            user.setStatus(UserStatus.LOCKED);
            user.setLockedReason(lockReason);
            refreshTokenRepository.revokeAllActiveByUserId(userId, Instant.now());
            notificationService.send(
                    userId,
                    "ACCOUNT_LOCKED",
                    "Tài khoản đã bị khóa tự động",
                    "Bạn đã vi phạm hủy/vắng mặt liên tiếp " + next + " lần. Vui lòng liên hệ quản trị viên VeloPitch.",
                    "/tai-khoan"
            );
        } else if (next == warnAt) {
            user.setCancelWarnedAt(Instant.now());
            notificationService.send(
                    userId,
                    "CANCEL_WARNING",
                    "Cảnh báo kỷ luật: Hủy kèo lần " + next + " liên tiếp",
                    "Nếu tiếp tục hủy hoặc vắng mặt ở lần thứ " + lockAt + ", tài khoản sẽ bị khóa tự động.",
                    "/tai-khoan"
            );
        }
        userRepository.save(user);
    }

    private void resetConsecutiveCancels(UUID userId) {
        userRepository.findById(userId).ifPresent(u -> {
            if (u.getConsecutiveCancels() > 0) {
                u.setConsecutiveCancels(0);
                userRepository.save(u);
            }
        });
    }

    private Match createMatchEntity(Slot slot,
                                    UUID createdByUserId,
                                    MatchCreatedByType createdByType,
                                    UUID teamAId,
                                    int splitA,
                                    int splitB,
                                    String note,
                                    int pointsReserved) {
        int depositPercent = settingService.getInt("deposit.percent", 15);
        int openExpireHours = settingService.getInt("match.open_expire_hours_before", 4);
        long depositEach = Math.round((slot.getPrice() * depositPercent) / 100.0);

        Match match = new Match();
        match.setId(UUID.randomUUID());
        match.setCode(generateUniqueCode());
        match.setSlotId(slot.getId());
        match.setCreatedByUserId(createdByUserId);
        match.setCreatedByType(createdByType);
        match.setTeamAId(teamAId);
        match.setSplitA(splitA);
        match.setSplitB(splitB);
        match.setTotalPrice(slot.getPrice());
        match.setDepositEach(depositEach);
        match.setStatus(MatchStatus.OPEN);
        match.setNote(note != null ? note.trim() : null);
        match.setOpenExpiresAt(slot.getStartAt().minus(openExpireHours, ChronoUnit.HOURS));
        match.setPointsReserved(pointsReserved);

        try {
            matchRepository.saveAndFlush(match);
        } catch (DataIntegrityViolationException ex) {
            throw new BusinessException(ErrorCode.SLOT_NOT_AVAILABLE, "Slot này đã có kèo đang hoạt động.");
        }

        slot.setMatchId(match.getId());
        slotRepository.save(slot);

        recordEvent(match.getId(), "CREATED", createdByUserId,
                Map.of("code", match.getCode(), "createdByType", createdByType.name()));
        return match;
    }

    private void createWaitingDeposit(Match match, UUID teamId, UUID userId) {
        Deposit d = new Deposit();
        d.setId(UUID.randomUUID());
        d.setMatchId(match.getId());
        d.setTeamId(teamId);
        d.setUserId(userId);
        d.setAmount(match.getDepositEach());
        d.setStatus(DepositStatus.WAITING);
        depositRepository.save(d);
    }

    private void ensureSlotBookable(Slot slot) {
        if (slot.getStatus() != SlotStatus.OPEN || slot.getMatchId() != null) {
            throw new BusinessException(ErrorCode.SLOT_NOT_AVAILABLE);
        }
        int cutoffHours = settingService.getInt("match.open_expire_hours_before", 4);
        Instant earliestKickoff = Instant.now().plus(cutoffHours, ChronoUnit.HOURS);
        if (!slot.getStartAt().isAfter(earliestKickoff)) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_ERROR,
                    "Chỉ được tạo kèo cho khung giờ còn hơn " + cutoffHours + " giờ trước giờ bóng lăn."
            );
        }
    }

    private void validateSplit(int splitA, int splitB) {
        if (splitA < 0 || splitB < 0 || splitA + splitB != 10) {
            throw new BusinessException(ErrorCode.INVALID_SPLIT);
        }
    }

    private User requireActiveUser(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHENTICATED));
        if (user.getStatus() == UserStatus.LOCKED) {
            throw new BusinessException(ErrorCode.ACCOUNT_LOCKED);
        }
        return user;
    }

    private Match findMatchForUpdate(String idOrCode) {
        try {
            UUID uuid = UUID.fromString(idOrCode);
            return matchRepository.findByIdForUpdate(uuid)
                    .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        } catch (IllegalArgumentException ignored) {
            return matchRepository.findByCodeForUpdate(idOrCode)
                    .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        }
    }

    private UUID resolveOwnerUserId(Slot slot) {
        Pitch pitch = pitchRepository.findById(slot.getPitchId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        Field field = fieldRepository.findById(pitch.getFieldId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        return field.getOwnerUserId();
    }

    private String generateUniqueCode() {
        for (int attempt = 0; attempt < 10; attempt++) {
            StringBuilder sb = new StringBuilder("VP");
            for (int i = 0; i < 6; i++) {
                sb.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
            }
            String candidate = sb.toString();
            if (matchRepository.findByCodeIgnoreCase(candidate).isEmpty()) {
                return candidate;
            }
        }
        return "VP" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();
    }

    private void recordEvent(UUID matchId, String type, UUID actorId, Map<String, Object> payload) {
        MatchEvent ev = new MatchEvent();
        ev.setId(UUID.randomUUID());
        ev.setMatchId(matchId);
        ev.setType(type);
        ev.setActorUserId(actorId);
        ev.setPayload(payload);
        ev.setAt(Instant.now());
        matchEventRepository.save(ev);
    }

    public MatchDtos.MatchDto toDto(Match m, UUID viewerUserId) {
        Slot slot = slotRepository.findById(m.getSlotId()).orElse(null);
        Pitch pitch = slot != null ? pitchRepository.findById(slot.getPitchId()).orElse(null) : null;
        Field field = pitch != null ? fieldRepository.findById(pitch.getFieldId()).orElse(null) : null;

        Team teamA = m.getTeamAId() != null ? teamRepository.findById(m.getTeamAId()).orElse(null) : null;
        Team teamB = m.getTeamBId() != null ? teamRepository.findById(m.getTeamBId()).orElse(null) : null;

        boolean revealPhones = m.getStatus() == MatchStatus.CONFIRMED
                || m.getStatus() == MatchStatus.COMPLETED
                || (field != null && field.getOwnerUserId().equals(viewerUserId));

        MatchDtos.TeamBriefDto teamADto = buildTeamBrief(teamA, revealPhones, viewerUserId);
        MatchDtos.TeamBriefDto teamBDto = buildTeamBrief(teamB, revealPhones, viewerUserId);

        List<Deposit> deposits = depositRepository.findByMatchId(m.getId());
        MatchDtos.DepositBriefDto depADto = deposits.stream()
                .filter(d -> d.getTeamId().equals(m.getTeamAId()))
                .findFirst()
                .map(d -> toDepositBrief(d, "A", teamA != null ? teamA.getName() : "Đội A", m.getCode()))
                .orElse(null);
        MatchDtos.DepositBriefDto depBDto = deposits.stream()
                .filter(d -> d.getTeamId().equals(m.getTeamBId()))
                .findFirst()
                .map(d -> toDepositBrief(d, "B", teamB != null ? teamB.getName() : "Đội B", m.getCode()))
                .orElse(null);

        return new MatchDtos.MatchDto(
                m.getId(),
                m.getCode(),
                m.getSlotId(),
                field != null ? field.getId() : null,
                field != null ? field.getName() : "",
                field != null ? field.getAddress() : "",
                field != null ? field.getDistrict() : "",
                pitch != null ? pitch.getId() : null,
                pitch != null ? pitch.getName() : "",
                pitch != null ? pitch.getPitchType().name() : "S7",
                slot != null ? slot.getStartAt() : m.getCreatedAt(),
                slot != null ? slot.getEndAt() : m.getCreatedAt(),
                m.getCreatedByUserId(),
                m.getCreatedByType().name(),
                teamADto,
                teamBDto,
                m.getSplitA(),
                m.getSplitB(),
                m.getTotalPrice(),
                m.getDepositEach(),
                m.getStatus().name(),
                m.getNote(),
                m.getPayDeadlineAt(),
                m.getOpenExpiresAt(),
                m.getCancelReason(),
                m.getOwnerReport() != null ? m.getOwnerReport().name() : null,
                m.getOwnerReportedAt(),
                depADto,
                depBDto,
                Instant.now()
        );
    }

    private MatchDtos.TeamBriefDto buildTeamBrief(Team team, boolean revealPhones, UUID viewerUserId) {
        if (team == null) return null;
        User captain = userRepository.findById(team.getOwnerUserId()).orElse(null);
        boolean canSeePhone = revealPhones || (viewerUserId != null && viewerUserId.equals(team.getOwnerUserId()));
        String phone = (captain != null && canSeePhone) ? captain.getPhone() : "";
        return new MatchDtos.TeamBriefDto(
                team.getId(),
                team.getName(),
                team.getLevel().name(),
                team.getDistrict(),
                team.getOwnerUserId(),
                captain != null ? captain.getFullName() : "",
                phone != null ? phone : ""
        );
    }

    private MatchDtos.DepositBriefDto toDepositBrief(Deposit d, String side, String teamName, String matchCode) {
        return new MatchDtos.DepositBriefDto(
                d.getId(),
                d.getMatchId(),
                d.getTeamId(),
                side,
                teamName,
                d.getUserId(),
                d.getAmount(),
                d.getStatus().name(),
                d.getPaidAt(),
                d.getMethod() != null ? d.getMethod().name() : null,
                "KEO " + matchCode + " " + side
        );
    }
}
