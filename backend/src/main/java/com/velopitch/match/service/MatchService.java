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
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;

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
        List<Match> base = Optional.ofNullable(status)
                .map(matchRepository::findByStatusOrderByCreatedAtDesc)
                .orElseGet(matchRepository::findAllByOrderByCreatedAtDesc);

        LocalDate todayVn = LocalDate.now(SlotService.VN_ZONE);
        Optional<String> districtOpt = trimNonBlank(district);
        Optional<String> splitOpt = trimNonBlank(split);
        Optional<String> dateOpt = trimNonBlank(date);
        Optional<String> timeSlotOpt = trimNonBlank(timeSlot);
        Optional<String> searchOpt = trimNonBlank(search).map(String::toLowerCase);

        return base.stream()
                .map(m -> toDto(m, viewerUserId))
                .filter(dto -> districtOpt.map(d -> dto.district().equalsIgnoreCase(d)).orElse(true))
                .filter(dto -> Optional.ofNullable(pitchType).map(pt -> dto.pitchType().equals(pt.name())).orElse(true))
                .filter(dto -> Optional.ofNullable(maxPrice).map(mp -> dto.totalPrice() <= mp).orElse(true))
                .filter(dto -> splitOpt.map(sp -> (dto.splitA() + "-" + dto.splitB()).equals(sp)).orElse(true))
                .filter(dto -> dateOpt.map(d -> matchesDateFilter(dto.startAt(), d, todayVn)).orElse(true))
                .filter(dto -> timeSlotOpt.map(ts -> matchesTimeSlotFilter(dto.startAt(), ts)).orElse(true))
                .filter(dto -> searchOpt.map(q -> matchesSearch(dto, q)).orElse(true))
                .toList();
    }

    @Transactional(readOnly = true)
    public MatchDtos.MatchDto getMatchByCode(String code, UUID viewerUserId) {
        return matchRepository.findByCodeIgnoreCase(code)
                .map(m -> toDto(m, viewerUserId))
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
    }

    @Transactional(readOnly = true)
    public List<MatchDtos.MatchDto> listMyMatches(UUID userId) {
        Set<UUID> myTeamIds = teamRepository.findByOwnerUserIdAndActiveTrueOrderByCreatedAtDesc(userId).stream()
                .map(Team::getId)
                .collect(Collectors.toSet());

        return matchRepository.findAllByOrderByCreatedAtDesc().stream()
                .filter(m -> m.getCreatedByUserId().equals(userId)
                        || Optional.ofNullable(m.getTeamAId()).map(myTeamIds::contains).orElse(false)
                        || Optional.ofNullable(m.getTeamBId()).map(myTeamIds::contains).orElse(false))
                .map(m -> toDto(m, userId))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<MatchDtos.MatchDto> listOwnerMatches(UUID ownerUserId) {
        List<UUID> pitchIds = fieldRepository.findByOwnerUserIdOrderByCreatedAtDesc(ownerUserId).stream()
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

                    UUID ownerUserId = resolveOwnerUserId(slot)
                            .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
                    pointsService.ensureEnoughPointsForMatch(ownerUserId);

                    Match match = createMatchEntity(slot, userId, MatchCreatedByType.PLAYER,
                            team.getId(), req.splitA(), req.splitB(), req.note(), 0);
                    return toDto(match, userId);
                })
        );
    }

    public MatchDtos.MatchDto createOwnerMatch(UUID ownerUserId, MatchDtos.CreateOwnerMatchRequest req) {
        validateSplit(req.splitA(), req.splitB());
        return lockHelper.executeWithLock("slot:" + req.slotId(), ErrorCode.SLOT_NOT_AVAILABLE, () ->
                transactionTemplate.execute(status -> {
                    fieldService.ensureOwnerApproved(ownerUserId);
                    Slot slot = slotRepository.findByIdForUpdate(req.slotId())
                            .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Không tìm thấy slot."));
                    resolveOwnerUserId(slot)
                            .filter(ownerUserId::equals)
                            .orElseThrow(() -> new BusinessException(ErrorCode.FORBIDDEN));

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

    @Transactional
    public void withdrawOpenMatch(String idOrCode, UUID userId) {
        Match match = findMatchForUpdate(idOrCode);
        if (match.getStatus() != MatchStatus.OPEN) {
            throw new BusinessException(ErrorCode.MATCH_NOT_OPEN, "Chỉ có thể gỡ kèo đang ở trạng thái Đang tìm đối (OPEN).");
        }
        Slot slot = slotRepository.findByIdForUpdate(match.getSlotId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        Optional<UUID> fieldOwnerOpt = resolveOwnerUserId(slot);
        boolean isOwnerOrCreator = match.getCreatedByUserId().equals(userId)
                || fieldOwnerOpt.map(userId::equals).orElse(false);
        if (!isOwnerOrCreator) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }

        if (match.getPointsReserved() > 0) {
            fieldOwnerOpt.ifPresent(ownerId ->
                    pointsService.releaseReservedPoints(ownerId, match.getId(), match.getCode(), match.getPointsReserved()));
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

        Optional<Team> teamAOpt = Optional.ofNullable(match.getTeamAId()).flatMap(teamRepository::findById);
        Optional<Team> teamBOpt = Optional.ofNullable(match.getTeamBId()).flatMap(teamRepository::findById);

        boolean isA = teamAOpt.map(Team::getOwnerUserId).map(userId::equals).orElse(false);
        boolean isB = teamBOpt.map(Team::getOwnerUserId).map(userId::equals).orElse(false);
        if (!isA && !isB) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Chỉ đội trưởng Đội A hoặc Đội B mới có quyền hủy kèo.");
        }

        int cutoffHours = settingService.getInt("match.cancel_cutoff_hours", 4);
        Instant latestCancelAt = slot.getStartAt().minus(cutoffHours, ChronoUnit.HOURS);
        if (Instant.now().isAfter(latestCancelAt)) {
            throw new BusinessException(
                    ErrorCode.CANCEL_TOO_LATE,
                    "Không thể hủy kèo trong vòng " + cutoffHours + " giờ trước giờ bóng lăn."
            );
        }

        depositRepository.findByMatchId(match.getId()).forEach(dep -> {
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
        });

        if (match.getPointsReserved() > 0) {
            resolveOwnerUserId(slot).ifPresent(ownerId ->
                    pointsService.releaseReservedPoints(ownerId, match.getId(), match.getCode(), match.getPointsReserved()));
            match.setPointsReserved(0);
        }
        slot.setStatus(SlotStatus.OPEN);
        slot.setMatchId(null);
        slotRepository.save(slot);

        match.setStatus(MatchStatus.CANCELLED);
        match.setCancelledByTeamId((isA ? teamAOpt : teamBOpt).map(Team::getId).orElse(null));
        match.setCancelReason(trimNonBlank(reason).orElse("Hủy kèo hợp lệ trước giờ đá"));
        matchRepository.save(match);

        applyCancelDiscipline(userId, "Hủy kèo liên tiếp lần thứ 3");

        (isA ? teamBOpt : teamAOpt)
                .map(Team::getOwnerUserId)
                .ifPresent(opponentId -> notificationService.send(
                        opponentId,
                        "MATCH_CANCELLED",
                        "Đối thủ đã hủy kèo " + match.getCode(),
                        "Kèo bị hủy trước " + cutoffHours + " giờ. Tiền cọc của đội bạn đã được hoàn 100% về Ví VeloPitch.",
                        "/vi"
                ));

        recordEvent(match.getId(), "CANCELLED", userId, Map.of("reason", match.getCancelReason()));
        return toDto(match, userId);
    }

    @Transactional
    public MatchDtos.MatchDto reportNoShow(UUID ownerUserId, String code, OwnerReportSide side, String ip) {
        Match match = findMatchForUpdate(code);
        Slot slot = slotRepository.findByIdForUpdate(match.getSlotId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        resolveOwnerUserId(slot)
                .filter(ownerUserId::equals)
                .orElseThrow(() -> new BusinessException(ErrorCode.FORBIDDEN));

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

    @Transactional
    public MatchDtos.MatchDto completeMatch(UUID matchId, UUID actorUserId) {
        Match match = matchRepository.findByIdForUpdate(matchId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (match.getStatus() != MatchStatus.CONFIRMED) {
            return toDto(match, actorUserId);
        }

        Slot slot = slotRepository.findByIdForUpdate(match.getSlotId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        Optional<UUID> ownerUserIdOpt = resolveOwnerUserId(slot);
        if (actorUserId != null && !ownerUserIdOpt.map(actorUserId::equals).orElse(false)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }

        long totalEscrow = 0;
        for (Deposit dep : depositRepository.findByMatchId(match.getId())) {
            Deposit lockedDep = depositRepository.findByIdForUpdate(dep.getId()).orElse(dep);
            if (lockedDep.getStatus() == DepositStatus.PAID) {
                totalEscrow += lockedDep.getAmount();
                lockedDep.setStatus(DepositStatus.APPLIED);
                depositRepository.save(lockedDep);
                resetConsecutiveCancels(lockedDep.getUserId());
            }
        }

        final long escrowAmount = totalEscrow;
        if (escrowAmount > 0) {
            ownerUserIdOpt.ifPresent(ownerId -> ledgerService.postJournal(
                    "MATCH_COMPLETED_SETTLEMENT",
                    match.getId(),
                    "MATCH",
                    match.getId(),
                    "Quyết toán tiền cọc 2 đội về chủ sân cho trận hoàn thành " + match.getCode(),
                    List.of(
                            LedgerService.LineSpec.debit(ledgerService.escrowAccount(match.getId(), match.getCode()), escrowAmount),
                            LedgerService.LineSpec.credit(ledgerService.ownerPayableAccount(ownerId), escrowAmount)
                    )
            ));
        }

        if (match.getPointsReserved() > 0 && !match.isPointsCharged()) {
            ownerUserIdOpt.ifPresent(ownerId -> {
                pointsService.chargeReservedPoints(ownerId, match.getId(), match.getCode(), match.getPointsReserved());
                match.setPointsCharged(true);
            });
        }

        match.setStatus(MatchStatus.COMPLETED);
        matchRepository.save(match);
        recordEvent(match.getId(), "COMPLETED", actorUserId, Map.of("totalEscrowApplied", escrowAmount));
        return toDto(match, actorUserId);
    }

    @Transactional
    public MatchDtos.MatchDto completeMatchByCode(String code, UUID ownerUserId) {
        Match match = matchRepository.findByCodeIgnoreCase(code)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        return completeMatch(match.getId(), ownerUserId);
    }

    @Transactional
    public int expireStaleOpenMatches(Instant now) {
        int count = 0;
        for (Match candidate : matchRepository.findByStatusAndOpenExpiresAtBefore(MatchStatus.OPEN, now)) {
            Optional<Match> lockedOpt = matchRepository.findByIdForUpdate(candidate.getId())
                    .filter(m -> m.getStatus() == MatchStatus.OPEN);
            if (lockedOpt.isEmpty()) continue;

            Match match = lockedOpt.get();
            slotRepository.findByIdForUpdate(match.getSlotId()).ifPresent(slot -> {
                if (match.getPointsReserved() > 0) {
                    resolveOwnerUserId(slot).ifPresent(ownerId ->
                            pointsService.releaseReservedPoints(ownerId, match.getId(), match.getCode(), match.getPointsReserved()));
                    match.setPointsReserved(0);
                }
                if (match.getId().equals(slot.getMatchId())) {
                    slot.setMatchId(null);
                    slotRepository.save(slot);
                }
            });

            match.setStatus(MatchStatus.EXPIRED);
            matchRepository.save(match);
            recordEvent(match.getId(), "EXPIRED_OPEN", null, Map.of("at", now.toString()));
            count++;
        }
        return count;
    }

    @Transactional
    public int settleElapsedConfirmedMatches(Instant now) {
        int reportWindowMinutes = settingService.getInt("match.noshow_report_minutes", 20);
        Instant cutoffEndAt = now.minus(reportWindowMinutes, ChronoUnit.MINUTES);
        List<Match> ready = matchRepository.findConfirmedMatchesEndedBefore(cutoffEndAt);
        ready.forEach(m -> completeMatch(m.getId(), null));
        return ready.size();
    }

    private void applyCancelDiscipline(UUID userId, String lockReason) {
        userRepository.findById(userId).ifPresent(user -> {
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
        });
    }

    private void resetConsecutiveCancels(UUID userId) {
        userRepository.findById(userId)
                .filter(u -> u.getConsecutiveCancels() > 0)
                .ifPresent(u -> {
                    u.setConsecutiveCancels(0);
                    userRepository.save(u);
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

        Match match = Match.builder()
                .id(UUID.randomUUID())
                .code(generateUniqueCode())
                .slotId(slot.getId())
                .createdByUserId(createdByUserId)
                .createdByType(createdByType)
                .teamAId(teamAId)
                .splitA(splitA)
                .splitB(splitB)
                .totalPrice(slot.getPrice())
                .depositEach(depositEach)
                .status(MatchStatus.OPEN)
                .note(trimNonBlank(note).orElse(null))
                .openExpiresAt(slot.getStartAt().minus(openExpireHours, ChronoUnit.HOURS))
                .pointsReserved(pointsReserved)
                .build();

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
        depositRepository.save(Deposit.builder()
                .id(UUID.randomUUID())
                .matchId(match.getId())
                .teamId(teamId)
                .userId(userId)
                .amount(match.getDepositEach())
                .status(DepositStatus.WAITING)
                .build());
    }

    private void ensureSlotBookable(Slot slot) {
        if (slot.getStatus() != SlotStatus.OPEN || slot.getMatchId() != null) {
            throw new BusinessException(ErrorCode.SLOT_NOT_AVAILABLE);
        }
        int cutoffHours = settingService.getInt("match.open_expire_hours_before", 4);
        if (!slot.getStartAt().isAfter(Instant.now().plus(cutoffHours, ChronoUnit.HOURS))) {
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
        return parseUuid(idOrCode)
                .flatMap(matchRepository::findByIdForUpdate)
                .or(() -> matchRepository.findByCodeForUpdate(idOrCode))
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
    }

    private Optional<UUID> parseUuid(String value) {
        try {
            return Optional.of(UUID.fromString(value));
        } catch (IllegalArgumentException ignored) {
            return Optional.empty();
        }
    }

    private Optional<UUID> resolveOwnerUserId(Slot slot) {
        return pitchRepository.findById(slot.getPitchId())
                .flatMap(pitch -> fieldRepository.findById(pitch.getFieldId()))
                .map(Field::getOwnerUserId);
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
        matchEventRepository.save(MatchEvent.builder()
                .id(UUID.randomUUID())
                .matchId(matchId)
                .type(type)
                .actorUserId(actorId)
                .payload(payload)
                .at(Instant.now())
                .build());
    }

    public MatchDtos.MatchDto toDto(Match m, UUID viewerUserId) {
        Optional<Slot> slotOpt = slotRepository.findById(m.getSlotId());
        Optional<Pitch> pitchOpt = slotOpt.flatMap(s -> pitchRepository.findById(s.getPitchId()));
        Optional<Field> fieldOpt = pitchOpt.flatMap(p -> fieldRepository.findById(p.getFieldId()));

        Optional<Team> teamAOpt = Optional.ofNullable(m.getTeamAId()).flatMap(teamRepository::findById);
        Optional<Team> teamBOpt = Optional.ofNullable(m.getTeamBId()).flatMap(teamRepository::findById);

        boolean revealPhones = m.getStatus() == MatchStatus.CONFIRMED
                || m.getStatus() == MatchStatus.COMPLETED
                || fieldOpt.map(Field::getOwnerUserId).map(id -> id.equals(viewerUserId)).orElse(false);

        List<Deposit> deposits = depositRepository.findByMatchId(m.getId());
        MatchDtos.DepositBriefDto depADto = deposits.stream()
                .filter(d -> d.getTeamId().equals(m.getTeamAId()))
                .findFirst()
                .map(d -> toDepositBrief(d, "A", teamAOpt.map(Team::getName).orElse("Đội A"), m.getCode()))
                .orElse(null);
        MatchDtos.DepositBriefDto depBDto = deposits.stream()
                .filter(d -> d.getTeamId().equals(m.getTeamBId()))
                .findFirst()
                .map(d -> toDepositBrief(d, "B", teamBOpt.map(Team::getName).orElse("Đội B"), m.getCode()))
                .orElse(null);

        return MatchDtos.MatchDto.builder()
                .id(m.getId())
                .code(m.getCode())
                .slotId(m.getSlotId())
                .fieldId(fieldOpt.map(Field::getId).orElse(null))
                .fieldName(fieldOpt.map(Field::getName).orElse(""))
                .fieldAddress(fieldOpt.map(Field::getAddress).orElse(""))
                .district(fieldOpt.map(Field::getDistrict).orElse(""))
                .pitchId(pitchOpt.map(Pitch::getId).orElse(null))
                .pitchName(pitchOpt.map(Pitch::getName).orElse(""))
                .pitchType(pitchOpt.map(p -> p.getPitchType().name()).orElse("S7"))
                .startAt(slotOpt.map(Slot::getStartAt).orElse(m.getCreatedAt()))
                .endAt(slotOpt.map(Slot::getEndAt).orElse(m.getCreatedAt()))
                .createdByUserId(m.getCreatedByUserId())
                .createdByType(m.getCreatedByType().name())
                .teamA(teamAOpt.map(t -> buildTeamBrief(t, revealPhones, viewerUserId)).orElse(null))
                .teamB(teamBOpt.map(t -> buildTeamBrief(t, revealPhones, viewerUserId)).orElse(null))
                .splitA(m.getSplitA())
                .splitB(m.getSplitB())
                .totalPrice(m.getTotalPrice())
                .depositEach(m.getDepositEach())
                .status(m.getStatus().name())
                .note(m.getNote())
                .payDeadlineAt(m.getPayDeadlineAt())
                .openExpiresAt(m.getOpenExpiresAt())
                .cancelReason(m.getCancelReason())
                .ownerReport(Optional.ofNullable(m.getOwnerReport()).map(Enum::name).orElse(null))
                .ownerReportedAt(m.getOwnerReportedAt())
                .depositA(depADto)
                .depositB(depBDto)
                .serverTime(Instant.now())
                .build();
    }

    private MatchDtos.TeamBriefDto buildTeamBrief(Team team, boolean revealPhones, UUID viewerUserId) {
        Optional<User> captainOpt = userRepository.findById(team.getOwnerUserId());
        boolean canSeePhone = revealPhones || Objects.equals(viewerUserId, team.getOwnerUserId());
        String phone = canSeePhone ? captainOpt.map(User::getPhone).orElse("") : "";

        return MatchDtos.TeamBriefDto.builder()
                .id(team.getId())
                .name(team.getName())
                .level(team.getLevel().name())
                .district(team.getDistrict())
                .ownerUserId(team.getOwnerUserId())
                .captainName(captainOpt.map(User::getFullName).orElse(""))
                .captainPhone(phone)
                .build();
    }

    private MatchDtos.DepositBriefDto toDepositBrief(Deposit d, String side, String teamName, String matchCode) {
        return MatchDtos.DepositBriefDto.builder()
                .id(d.getId())
                .matchId(d.getMatchId())
                .teamId(d.getTeamId())
                .teamSide(side)
                .teamName(teamName)
                .userId(d.getUserId())
                .amount(d.getAmount())
                .status(d.getStatus().name())
                .paidAt(d.getPaidAt())
                .method(Optional.ofNullable(d.getMethod()).map(Enum::name).orElse(null))
                .transferNote("KEO " + matchCode + " " + side)
                .build();
    }

    private boolean matchesDateFilter(Instant startAt, String date, LocalDate todayVn) {
        LocalDate matchDate = startAt.atZone(SlotService.VN_ZONE).toLocalDate();
        if ("TODAY".equalsIgnoreCase(date)) return matchDate.equals(todayVn);
        if ("TOMORROW".equalsIgnoreCase(date)) return matchDate.equals(todayVn.plusDays(1));
        if ("WEEKEND".equalsIgnoreCase(date)) {
            int dow = matchDate.getDayOfWeek().getValue();
            return dow == 6 || dow == 7;
        }
        return matchDate.toString().equals(date);
    }

    private boolean matchesTimeSlotFilter(Instant startAt, String timeSlot) {
        int hr = startAt.atZone(SlotService.VN_ZONE).getHour();
        if ("MORNING".equalsIgnoreCase(timeSlot)) return hr < 12;
        if ("AFTERNOON".equalsIgnoreCase(timeSlot)) return hr >= 12 && hr < 18;
        if ("EVENING".equalsIgnoreCase(timeSlot)) return hr >= 18;
        return true;
    }

    private boolean matchesSearch(MatchDtos.MatchDto dto, String q) {
        return dto.code().toLowerCase().contains(q)
                || dto.fieldName().toLowerCase().contains(q)
                || dto.district().toLowerCase().contains(q)
                || Optional.ofNullable(dto.teamA()).map(t -> t.name().toLowerCase().contains(q)).orElse(false);
    }

    private Optional<String> trimNonBlank(String value) {
        return Optional.ofNullable(value).map(String::trim).filter(s -> !s.isBlank());
    }
}
