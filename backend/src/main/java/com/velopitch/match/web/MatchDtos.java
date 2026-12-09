package com.velopitch.match.web;

import com.velopitch.match.domain.OwnerReportSide;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import lombok.Builder;

import java.time.Instant;
import java.util.UUID;

public final class MatchDtos {

    public record CreatePlayerMatchRequest(
            @NotNull UUID slotId,
            @NotNull UUID teamId,
            @Min(0) @Max(10) int splitA,
            @Min(0) @Max(10) int splitB,
            @Size(max = 200) String note
    ) {}

    public record CreateOwnerMatchRequest(
            @NotNull UUID slotId,
            @Min(0) @Max(10) int splitA,
            @Min(0) @Max(10) int splitB,
            @Size(max = 200) String note
    ) {}

    public record AcceptMatchRequest(
            @NotNull UUID teamId
    ) {}

    public record CancelMatchRequest(
            @Size(max = 300) String reason
    ) {}

    public record ReportNoShowRequest(
            @NotNull OwnerReportSide side
    ) {}

    @Builder
    public record TeamBriefDto(
            UUID id,
            String name,
            String level,
            String district,
            UUID ownerUserId,
            String captainName,
            String captainPhone
    ) {}

    @Builder
    public record DepositBriefDto(
            UUID id,
            UUID matchId,
            UUID teamId,
            String teamSide,
            String teamName,
            UUID userId,
            long amount,
            String status,
            Instant paidAt,
            String method,
            String transferNote
    ) {}

    @Builder
    public record MatchDto(
            UUID id,
            String code,
            UUID slotId,
            UUID fieldId,
            String fieldName,
            String fieldAddress,
            String district,
            UUID pitchId,
            String pitchName,
            String pitchType,
            Instant startAt,
            Instant endAt,
            UUID createdByUserId,
            String createdByType,
            TeamBriefDto teamA,
            TeamBriefDto teamB,
            int splitA,
            int splitB,
            long totalPrice,
            long depositEach,
            String status,
            String note,
            Instant payDeadlineAt,
            Instant openExpiresAt,
            String cancelReason,
            String ownerReport,
            Instant ownerReportedAt,
            DepositBriefDto depositA,
            DepositBriefDto depositB,
            Instant serverTime
    ) {}
}
