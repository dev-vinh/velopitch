package com.velopitch.slot.web;

import com.velopitch.slot.domain.SlotStatus;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import lombok.Builder;

import java.time.Instant;
import java.util.UUID;

public final class SlotDtos {

    public record CreateSlotRequest(
            @NotNull UUID fieldId,
            @NotNull UUID pitchId,
            @NotNull Instant startAt,
            @NotNull Instant endAt,
            @Min(10000) long price
    ) {}

    public record UpdateSlotStatusRequest(
            @NotNull SlotStatus status
    ) {}

    @Builder
    public record SlotDto(
            UUID id,
            UUID fieldId,
            String fieldName,
            String district,
            UUID pitchId,
            String pitchName,
            String pitchType,
            Instant startAt,
            Instant endAt,
            long price,
            String status,
            UUID matchId,
            String matchCode,
            String matchLabel,
            String source,
            String sheetRowRef
    ) {}
}
