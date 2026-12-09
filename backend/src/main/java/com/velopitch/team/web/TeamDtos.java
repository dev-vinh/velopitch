package com.velopitch.team.web;

import com.velopitch.team.domain.TeamLevel;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import lombok.Builder;

import java.util.List;
import java.util.UUID;

public final class TeamDtos {

    public record CreateTeamRequest(
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Size(max = 80) String district,
            @NotNull TeamLevel level,
            String logoUrl
    ) {}

    public record UpdateTeamRequest(
            @Size(max = 120) String name,
            @Size(max = 80) String district,
            TeamLevel level,
            String logoUrl
    ) {}

    public record AddMemberRequest(
            @NotBlank @Size(max = 150) String fullName,
            @Size(max = 30) String phone,
            @Min(1) @Max(99) Integer jerseyNo
    ) {}

    @Builder
    public record TeamMemberDto(
            UUID id,
            UUID teamId,
            String fullName,
            String phone,
            Integer jerseyNo
    ) {}

    @Builder
    public record TeamDto(
            UUID id,
            UUID ownerUserId,
            String name,
            String district,
            String level,
            String logoUrl,
            boolean isActive,
            String captainName,
            String captainPhone,
            List<TeamMemberDto> members
    ) {}
}
