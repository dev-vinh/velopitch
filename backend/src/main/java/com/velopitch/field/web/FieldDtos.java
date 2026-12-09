package com.velopitch.field.web;

import com.velopitch.field.domain.PitchType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import lombok.Builder;

import java.util.List;
import java.util.UUID;

public final class FieldDtos {

    public record CreateFieldRequest(
            @NotBlank @Size(max = 200) String name,
            @NotBlank String address,
            @NotBlank @Size(max = 80) String district,
            String description,
            @Size(max = 30) String phonePublic,
            List<String> images
    ) {}

    public record CreatePitchRequest(
            @NotBlank @Size(max = 100) String name,
            @NotNull PitchType pitchType
    ) {}

    public record UpdatePitchRequest(
            @Size(max = 100) String name,
            Boolean active
    ) {}

    @Builder
    public record PitchDto(
            UUID id,
            UUID fieldId,
            String name,
            String pitchType,
            boolean isActive
    ) {}

    @Builder
    public record FieldDto(
            UUID id,
            UUID ownerUserId,
            String name,
            String address,
            String district,
            String description,
            String phonePublic,
            List<String> images,
            boolean isActive,
            List<PitchDto> pitches,
            long openSlots7Days,
            Long minPrice,
            Long maxPrice
    ) {}
}
