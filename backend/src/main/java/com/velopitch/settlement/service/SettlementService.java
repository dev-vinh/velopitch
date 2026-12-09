package com.velopitch.settlement.service;

import com.velopitch.field.domain.Pitch;
import com.velopitch.field.repo.PitchRepository;
import com.velopitch.match.domain.Match;
import com.velopitch.match.repo.MatchRepository;
import com.velopitch.settlement.domain.Settlement;
import com.velopitch.settlement.domain.SettlementItem;
import com.velopitch.settlement.repo.SettlementItemRepository;
import com.velopitch.settlement.repo.SettlementRepository;
import com.velopitch.slot.domain.Slot;
import com.velopitch.slot.repo.SlotRepository;
import com.velopitch.slot.service.SlotService;
import com.velopitch.team.domain.Team;
import com.velopitch.team.repo.TeamRepository;
import com.velopitch.wallet.repo.LedgerAccountRepository;
import com.velopitch.wallet.service.LedgerService;
import lombok.Builder;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
@RequiredArgsConstructor
public class SettlementService {

    private final SettlementRepository settlementRepository;
    private final SettlementItemRepository itemRepository;
    private final LedgerAccountRepository ledgerAccountRepository;
    private final MatchRepository matchRepository;
    private final SlotRepository slotRepository;
    private final PitchRepository pitchRepository;
    private final TeamRepository teamRepository;
    private final JdbcTemplate jdbcTemplate;

    @Builder
    public record SettlementItemDto(
            UUID id,
            String matchCode,
            String pitchName,
            Instant playedAt,
            String teamsLabel,
            long amount,
            String typeLabel
    ) {}

    @Builder
    public record SettlementDto(
            UUID id,
            LocalDate periodStart,
            LocalDate periodEnd,
            String periodType,
            long totalAmount,
            String status,
            Instant paidAt,
            String note,
            List<SettlementItemDto> items
    ) {}

    @Transactional(readOnly = true)
    public List<SettlementDto> listForOwner(UUID ownerUserId) {
        List<Settlement> persisted = settlementRepository.findByOwnerUserIdOrderByPeriodStartDesc(ownerUserId);
        Set<UUID> settledMatchIds = new HashSet<>();
        List<SettlementDto> results = new ArrayList<>();

        for (Settlement s : persisted) {
            List<SettlementItem> items = itemRepository.findBySettlementId(s.getId());
            items.forEach(i -> settledMatchIds.add(i.getMatchId()));
            List<SettlementItemDto> itemDtos = items.stream()
                    .map(i -> buildItemDto(i.getId(), i.getMatchId(), i.getAmount(), "Tiền cọc áp dụng thanh toán sân"))
                    .toList();
            long days = ChronoUnit.DAYS.between(s.getPeriodStart(), s.getPeriodEnd()) + 1;
            results.add(SettlementDto.builder()
                    .id(s.getId())
                    .periodStart(s.getPeriodStart())
                    .periodEnd(s.getPeriodEnd())
                    .periodType(days <= 10 ? "WEEKLY" : "MONTHLY")
                    .totalAmount(s.getTotalAmount())
                    .status(s.getStatus())
                    .paidAt(s.getPaidAt())
                    .note(s.getNote())
                    .items(itemDtos)
                    .build());
        }

        // Compute live un-settled period directly from OWNER_PAYABLE double-entry ledger entries
        ledgerAccountRepository.findByCode(LedgerService.ownerPayableAccountCode(ownerUserId))
                .ifPresent(payableAcc -> {
                    String sql = """
                            SELECT j.match_id, j.kind, SUM(l.credit - l.debit) AS net_amount
                            FROM ledger_lines l
                            JOIN ledger_journals j ON j.id = l.journal_id
                            WHERE l.account_id = ? AND j.match_id IS NOT NULL
                            GROUP BY j.match_id, j.kind
                            HAVING SUM(l.credit - l.debit) > 0
                            """;
                    List<SettlementItemDto> pendingItems = new ArrayList<>();
                    jdbcTemplate.query(sql, rs -> {
                        UUID matchId = UUID.fromString(rs.getString("match_id"));
                        if (settledMatchIds.contains(matchId)) return;
                        long netAmount = rs.getLong("net_amount");
                        String kind = rs.getString("kind");
                        String typeLabel = "MATCH_SETTLED".equals(kind)
                                ? "Tiền cọc trận hoàn thành (30%)"
                                : "Phân bổ tiền cọc phạt vắng mặt";
                        pendingItems.add(buildItemDto(UUID.nameUUIDFromBytes((matchId + ":" + kind).getBytes()), matchId, netAmount, typeLabel));
                    }, payableAcc.getId());

                    if (!pendingItems.isEmpty()) {
                        LocalDate todayVn = LocalDate.now(SlotService.VN_ZONE);
                        LocalDate weekStart = todayVn.with(DayOfWeek.MONDAY);
                        LocalDate weekEnd = weekStart.plusDays(6);
                        long total = pendingItems.stream().mapToLong(SettlementItemDto::amount).sum();
                        results.add(0, SettlementDto.builder()
                                .id(UUID.nameUUIDFromBytes(("DRAFT:" + ownerUserId + ":" + weekStart).getBytes()))
                                .periodStart(weekStart)
                                .periodEnd(weekEnd)
                                .periodType("WEEKLY")
                                .totalAmount(total)
                                .status("DRAFT")
                                .note("Kỳ đối soát hiện tại (tự động tổng hợp từ sổ cái)")
                                .items(pendingItems)
                                .build());
                    }
                });

        return results;
    }

    private SettlementItemDto buildItemDto(UUID itemId, UUID matchId, long amount, String typeLabel) {
        Optional<Match> matchOpt = matchRepository.findById(matchId);
        Optional<Slot> slotOpt = matchOpt.flatMap(m -> slotRepository.findById(m.getSlotId()));
        Optional<Pitch> pitchOpt = slotOpt.flatMap(s -> pitchRepository.findById(s.getPitchId()));
        String teamAName = matchOpt.map(Match::getTeamAId).flatMap(teamRepository::findById).map(Team::getName).orElse("Đội A");
        String teamBName = matchOpt.map(Match::getTeamBId).flatMap(teamRepository::findById).map(Team::getName).orElse("Đội B");

        return SettlementItemDto.builder()
                .id(itemId)
                .matchCode(matchOpt.map(Match::getCode).orElse(matchId.toString().substring(0, 8)))
                .pitchName(pitchOpt.map(Pitch::getName).orElse("Sân bóng"))
                .playedAt(slotOpt.map(Slot::getStartAt).orElseGet(Instant::now))
                .teamsLabel(teamAName + " vs " + teamBName)
                .amount(amount)
                .typeLabel(typeLabel)
                .build();
    }
}
