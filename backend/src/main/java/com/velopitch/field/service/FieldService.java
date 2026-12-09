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
import com.velopitch.identity.domain.OwnerProfile;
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
        List<Field> fields = fieldRepository.findByActiveTrueOrderByCreatedAtDesc();
        return fields.stream()
                .filter(f -> district == null || district.isBlank() || f.getDistrict().equalsIgnoreCase(district.trim()))
                .filter(f -> {
                    if (search == null || search.isBlank()) return true;
                    String q = search.trim().toLowerCase();
                    return f.getName().toLowerCase().contains(q)
                            || f.getAddress().toLowerCase().contains(q)
                            || f.getDistrict().toLowerCase().contains(q);
                })
                .map(this::toDto)
                .filter(dto -> pitchType == null || dto.pitches().stream()
                        .anyMatch(p -> p.pitchType().equals(pitchType.name())))
                .toList();
    }

    @Transactional(readOnly = true)
    public FieldDtos.FieldDto getField(UUID id) {
        Field field = fieldRepository.findById(id)
                .filter(Field::isActive)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        return toDto(field);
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

        Field field = new Field();
        field.setId(UUID.randomUUID());
        field.setOwnerUserId(ownerUserId);
        field.setName(req.name().trim());
        field.setAddress(req.address().trim());
        field.setDistrict(req.district().trim());
        field.setDescription(req.description() != null ? req.description().trim() : null);
        field.setPhonePublic(req.phonePublic() != null ? req.phonePublic().trim() : null);
        field.setImages(req.images() != null ? new ArrayList<>(req.images()) : new ArrayList<>());
        field.setActive(true);
        fieldRepository.save(field);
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

        Pitch pitch = new Pitch();
        pitch.setId(UUID.randomUUID());
        pitch.setFieldId(fieldId);
        pitch.setName(trimmedName);
        pitch.setPitchType(req.pitchType());
        pitch.setActive(true);
        pitchRepository.save(pitch);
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
        if (req.name() != null && !req.name().isBlank()) {
            pitch.setName(req.name().trim());
        }
        if (req.active() != null) {
            pitch.setActive(req.active());
        }
        pitchRepository.save(pitch);
        return toPitchDto(pitch);
    }

    public void ensureOwnerApproved(UUID ownerUserId) {
        OwnerProfile profile = ownerProfileRepository.findById(ownerUserId)
                .orElseThrow(() -> new BusinessException(ErrorCode.OWNER_NOT_APPROVED));
        if (profile.getApprovalStatus() != ApprovalStatus.APPROVED) {
            throw new BusinessException(ErrorCode.OWNER_NOT_APPROVED);
        }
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

        return new FieldDtos.FieldDto(
                field.getId(),
                field.getOwnerUserId(),
                field.getName(),
                field.getAddress(),
                field.getDistrict(),
                field.getDescription(),
                field.getPhonePublic(),
                field.getImages() != null ? field.getImages() : List.of(),
                field.isActive(),
                pitches.stream().map(this::toPitchDto).toList(),
                openSlots,
                minPrice,
                maxPrice
        );
    }

    private FieldDtos.PitchDto toPitchDto(Pitch p) {
        return new FieldDtos.PitchDto(p.getId(), p.getFieldId(), p.getName(), p.getPitchType().name(), p.isActive());
    }
}
