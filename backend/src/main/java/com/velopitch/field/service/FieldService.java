package com.velopitch.field.service;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.field.domain.Field;
import com.velopitch.field.domain.Pitch;
import com.velopitch.field.domain.PitchType;
import com.velopitch.field.repo.FieldRepository;
import com.velopitch.field.repo.PitchRepository;
import com.velopitch.field.web.FieldDtos;
import com.velopitch.identity.domain.ApprovalStatus;
import com.velopitch.identity.repo.OwnerProfileRepository;
import com.velopitch.slot.domain.SlotStatus;
import com.velopitch.slot.repo.SlotRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class FieldService {

    private final FieldRepository fieldRepository;
    private final PitchRepository pitchRepository;
    private final SlotRepository slotRepository;
    private final OwnerProfileRepository ownerProfileRepository;

    @Transactional(readOnly = true)
    public List<FieldDtos.FieldDto> listPublicFields(String district, PitchType pitchType, String search) {
        Optional<String> districtOpt = Optional.ofNullable(district).map(String::trim).filter(s -> !s.isBlank());
        Optional<String> searchOpt = Optional.ofNullable(search).map(s -> s.trim().toLowerCase()).filter(s -> !s.isBlank());

        return fieldRepository.findByActiveTrueOrderByCreatedAtDesc().stream()
                .filter(f -> districtOpt.map(d -> f.getDistrict().equalsIgnoreCase(d)).orElse(true))
                .filter(f -> searchOpt.map(q -> f.getName().toLowerCase().contains(q)
                        || f.getAddress().toLowerCase().contains(q)
                        || f.getDistrict().toLowerCase().contains(q)).orElse(true))
                .map(this::toDto)
                .filter(dto -> Optional.ofNullable(pitchType)
                        .map(pt -> dto.pitches().stream().anyMatch(p -> p.pitchType().equals(pt.name())))
                        .orElse(true))
                .toList();
    }

    @Transactional(readOnly = true)
    public FieldDtos.FieldDto getField(UUID id) {
        return fieldRepository.findById(id)
                .filter(Field::isActive)
                .map(this::toDto)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
    }

    @Transactional(readOnly = true)
    public List<FieldDtos.FieldDto> listOwnerFields(UUID ownerUserId) {
        return fieldRepository.findByOwnerUserIdOrderByCreatedAtDesc(ownerUserId).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public FieldDtos.FieldDto createField(UUID ownerUserId, FieldDtos.CreateFieldRequest req) {
        ensureOwnerApproved(ownerUserId);

        Field field = fieldRepository.save(Field.builder()
                .id(UUID.randomUUID())
                .ownerUserId(ownerUserId)
                .name(req.name().trim())
                .address(req.address().trim())
                .district(req.district().trim())
                .description(Optional.ofNullable(req.description()).map(String::trim).orElse(null))
                .phonePublic(Optional.ofNullable(req.phonePublic()).map(String::trim).orElse(null))
                .images(Optional.ofNullable(req.images()).map(ArrayList::new).orElseGet(ArrayList::new))
                .active(true)
                .build());
        return toDto(field);
    }

    @Transactional
    public FieldDtos.PitchDto createPitch(UUID ownerUserId, UUID fieldId, FieldDtos.CreatePitchRequest req) {
        ensureOwnerApproved(ownerUserId);
        Field field = fieldRepository.findById(fieldId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (!field.getOwnerUserId().equals(ownerUserId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        String trimmedName = req.name().trim();
        if (pitchRepository.existsByFieldIdAndNameIgnoreCase(fieldId, trimmedName)) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Tên sân con đã tồn tại trong cụm sân này.");
        }

        Pitch pitch = pitchRepository.save(Pitch.builder()
                .id(UUID.randomUUID())
                .fieldId(fieldId)
                .name(trimmedName)
                .pitchType(req.pitchType())
                .active(true)
                .build());
        return toPitchDto(pitch);
    }

    @Transactional
    public FieldDtos.PitchDto updatePitch(UUID ownerUserId, UUID pitchId, FieldDtos.UpdatePitchRequest req) {
        Pitch pitch = pitchRepository.findById(pitchId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        Field field = fieldRepository.findById(pitch.getFieldId())
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (!field.getOwnerUserId().equals(ownerUserId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        Optional.ofNullable(req.name()).map(String::trim).filter(s -> !s.isBlank()).ifPresent(pitch::setName);
        Optional.ofNullable(req.active()).ifPresent(pitch::setActive);
        pitchRepository.save(pitch);
        return toPitchDto(pitch);
    }

    public void ensureOwnerApproved(UUID ownerUserId) {
        ownerProfileRepository.findById(ownerUserId)
                .filter(p -> p.getApprovalStatus() == ApprovalStatus.APPROVED)
                .orElseThrow(() -> new BusinessException(ErrorCode.OWNER_NOT_APPROVED));
    }

    public FieldDtos.FieldDto toDto(Field field) {
        List<Pitch> pitches = pitchRepository.findByFieldIdOrderByNameAsc(field.getId());
        List<UUID> pitchIds = pitches.stream().map(Pitch::getId).toList();
        long openSlots = 0;
        Long minPrice = null;
        Long maxPrice = null;
        if (!pitchIds.isEmpty()) {
            Instant now = Instant.now();
            openSlots = slotRepository.countByPitchIdsAndStatusInWindow(
                    pitchIds, SlotStatus.OPEN, now, now.plus(7, ChronoUnit.DAYS));
            minPrice = slotRepository.findMinPriceByPitchIds(pitchIds);
            maxPrice = slotRepository.findMaxPriceByPitchIds(pitchIds);
        }

        return FieldDtos.FieldDto.builder()
                .id(field.getId())
                .ownerUserId(field.getOwnerUserId())
                .name(field.getName())
                .address(field.getAddress())
                .district(field.getDistrict())
                .description(field.getDescription())
                .phonePublic(field.getPhonePublic())
                .images(Optional.ofNullable(field.getImages()).orElseGet(List::of))
                .isActive(field.isActive())
                .pitches(pitches.stream().map(this::toPitchDto).toList())
                .openSlots7Days(openSlots)
                .minPrice(minPrice)
                .maxPrice(maxPrice)
                .build();
    }

    private FieldDtos.PitchDto toPitchDto(Pitch p) {
        return FieldDtos.PitchDto.builder()
                .id(p.getId())
                .fieldId(p.getFieldId())
                .name(p.getName())
                .pitchType(p.getPitchType().name())
                .isActive(p.isActive())
                .build();
    }
}
