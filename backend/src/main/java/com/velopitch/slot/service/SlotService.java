package com.velopitch.slot.service;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.field.domain.Field;
import com.velopitch.field.domain.Pitch;
import com.velopitch.field.domain.PitchType;
import com.velopitch.field.repo.FieldRepository;
import com.velopitch.field.repo.PitchRepository;
import com.velopitch.field.service.FieldService;
import com.velopitch.slot.domain.Slot;
import com.velopitch.slot.domain.SlotSource;
import com.velopitch.slot.domain.SlotStatus;
import com.velopitch.slot.repo.SlotRepository;
import com.velopitch.slot.web.SlotDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SlotService {

    public static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final SlotRepository slotRepository;
    private final FieldRepository fieldRepository;
    private final PitchRepository pitchRepository;
    private final FieldService fieldService;
    private final JdbcTemplate jdbcTemplate;

    @Transactional(readOnly = true)
    public List<SlotDtos.SlotDto> listSlots(UUID fieldId, LocalDate dateVn, PitchType pitchType, boolean onlyOpen) {
        List<Field> fields = Optional.ofNullable(fieldId)
                .map(id -> fieldRepository.findById(id).map(List::of).orElseGet(List::of))
                .orElseGet(fieldRepository::findByActiveTrueOrderByCreatedAtDesc);

        if (fields.isEmpty()) return List.of();

        Map<UUID, Field> fieldById = fields.stream()
                .collect(Collectors.toMap(Field::getId, Function.identity()));

        List<Pitch> pitches = fields.stream()
                .flatMap(f -> pitchRepository.findByFieldIdAndActiveTrue(f.getId()).stream())
                .filter(p -> pitchType == null || p.getPitchType() == pitchType)
                .toList();

        if (pitches.isEmpty()) return List.of();

        Map<UUID, Pitch> pitchById = pitches.stream()
                .collect(Collectors.toMap(Pitch::getId, Function.identity()));
        List<UUID> pitchIds = List.copyOf(pitchById.keySet());

        List<Slot> slots = Optional.ofNullable(dateVn)
                .map(d -> slotRepository.findByPitchIdInAndStartAtBetweenOrderByStartAtAsc(
                        pitchIds,
                        d.atStartOfDay(VN_ZONE).toInstant(),
                        d.plusDays(1).atStartOfDay(VN_ZONE).toInstant().minusMillis(1)))
                .orElseGet(() -> slotRepository.findByPitchIdInOrderByStartAtAsc(pitchIds));

        Map<UUID, MatchLabel> matchLabels = loadMatchLabels(
                slots.stream().map(Slot::getMatchId).filter(Objects::nonNull).distinct().toList()
        );

        return slots.stream()
                .filter(s -> !onlyOpen || s.getStatus() == SlotStatus.OPEN)
                .map(s -> {
                    Optional<Pitch> pitchOpt = Optional.ofNullable(pitchById.get(s.getPitchId()));
                    Optional<Field> fieldOpt = pitchOpt.map(Pitch::getFieldId).map(fieldById::get);
                    Optional<MatchLabel> labelOpt = Optional.ofNullable(s.getMatchId()).map(matchLabels::get);
                    return toDto(s, fieldOpt, pitchOpt, labelOpt);
                })
                .toList();
    }

    @Transactional
    public SlotDtos.SlotDto createManualSlot(UUID ownerUserId, SlotDtos.CreateSlotRequest req) {
        fieldService.ensureOwnerApproved(ownerUserId);

        if (!req.endAt().isAfter(req.startAt())) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Giờ kết thúc phải sau giờ bắt đầu.");
        }
        Field field = fieldRepository.findById(req.fieldId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (!field.getOwnerUserId().equals(ownerUserId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        Pitch pitch = pitchRepository.findById(req.pitchId())
                .filter(p -> p.getFieldId().equals(field.getId()))
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Không tìm thấy sân con thuộc cụm sân này."));

        Slot slot = Slot.builder()
                .id(UUID.randomUUID())
                .pitchId(pitch.getId())
                .startAt(req.startAt())
                .endAt(req.endAt())
                .price(req.price())
                .status(SlotStatus.OPEN)
                .source(SlotSource.MANUAL)
                .build();

        try {
            slotRepository.saveAndFlush(slot);
        } catch (DataIntegrityViolationException ex) {
            throw new BusinessException(ErrorCode.SLOT_NOT_AVAILABLE, "Khung giờ này bị trùng với một slot khác trên cùng sân.");
        }

        return toDto(slot, Optional.of(field), Optional.of(pitch), Optional.empty());
    }

    @Transactional
    public SlotDtos.SlotDto updateSlotStatus(UUID ownerUserId, UUID slotId, SlotStatus nextStatus) {
        if (nextStatus != SlotStatus.OPEN && nextStatus != SlotStatus.CLOSED) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Chủ sân chỉ được phép Mở (OPEN) hoặc Đóng (CLOSED) slot.");
        }
        Slot slot = slotRepository.findByIdForUpdate(slotId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        Pitch pitch = pitchRepository.findById(slot.getPitchId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        Field field = fieldRepository.findById(pitch.getFieldId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (!field.getOwnerUserId().equals(ownerUserId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        if (slot.getStatus() == SlotStatus.HELD || slot.getStatus() == SlotStatus.CONFIRMED) {
            throw new BusinessException(ErrorCode.SLOT_NOT_AVAILABLE, "Không thể đóng/mở slot đang có kèo giữ chỗ hoặc đã chốt.");
        }

        slot.setStatus(nextStatus);
        try {
            slotRepository.saveAndFlush(slot);
        } catch (DataIntegrityViolationException ex) {
            throw new BusinessException(ErrorCode.SLOT_NOT_AVAILABLE, "Không thể mở lại slot vì trùng giờ với slot khác.");
        }
        return toDto(slot, Optional.of(field), Optional.of(pitch), Optional.empty());
    }

    private record MatchLabel(String code, String label) {}

    private Map<UUID, MatchLabel> loadMatchLabels(List<UUID> matchIds) {
        if (matchIds.isEmpty()) return Map.of();
        String placeholders = matchIds.stream().map(id -> "?").collect(Collectors.joining(","));
        String sql = """
                SELECT m.id, m.code, m.status, ta.name AS team_a_name, tb.name AS team_b_name
                FROM matches m
                LEFT JOIN teams ta ON ta.id = m.team_a_id
                LEFT JOIN teams tb ON tb.id = m.team_b_id
                WHERE m.id IN (""" + placeholders + ")";
        Map<UUID, MatchLabel> result = new HashMap<>();
        jdbcTemplate.query(sql, rs -> {
            UUID id = UUID.fromString(rs.getString("id"));
            String code = rs.getString("code");
            String teamA = Optional.ofNullable(rs.getString("team_a_name")).orElse("Chủ sân đăng");
            String teamBPart = Optional.ofNullable(rs.getString("team_b_name"))
                    .map(name -> " vs " + name)
                    .orElse(" · Tìm đối");
            result.put(id, new MatchLabel(code, teamA + teamBPart + " · " + code));
        }, matchIds.toArray());
        return result;
    }

    private SlotDtos.SlotDto toDto(Slot s,
                                   Optional<Field> fieldOpt,
                                   Optional<Pitch> pitchOpt,
                                   Optional<MatchLabel> labelOpt) {
        return SlotDtos.SlotDto.builder()
                .id(s.getId())
                .fieldId(fieldOpt.map(Field::getId).orElse(null))
                .fieldName(fieldOpt.map(Field::getName).orElse(null))
                .district(fieldOpt.map(Field::getDistrict).orElse(null))
                .pitchId(s.getPitchId())
                .pitchName(pitchOpt.map(Pitch::getName).orElse(null))
                .pitchType(pitchOpt.map(p -> p.getPitchType().name()).orElse(null))
                .startAt(s.getStartAt())
                .endAt(s.getEndAt())
                .price(s.getPrice())
                .status(s.getStatus().name())
                .matchId(s.getMatchId())
                .matchCode(labelOpt.map(MatchLabel::code).orElse(null))
                .matchLabel(labelOpt.map(MatchLabel::label).orElse(null))
                .source(s.getSource().name())
                .sheetRowRef(s.getSheetRowRef())
                .build();
    }
}
