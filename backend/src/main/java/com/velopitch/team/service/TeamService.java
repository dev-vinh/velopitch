package com.velopitch.team.service;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.identity.domain.User;
import com.velopitch.identity.repo.UserRepository;
import com.velopitch.team.domain.Team;
import com.velopitch.team.domain.TeamMember;
import com.velopitch.team.repo.TeamMemberRepository;
import com.velopitch.team.repo.TeamRepository;
import com.velopitch.team.web.TeamDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class TeamService {

    private final TeamRepository teamRepository;
    private final TeamMemberRepository teamMemberRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public List<TeamDtos.TeamDto> listMyTeams(UUID userId) {
        User owner = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        return teamRepository.findByOwnerUserIdAndActiveTrueOrderByCreatedAtDesc(userId).stream()
                .map(t -> toDto(t, Optional.of(owner)))
                .toList();
    }

    @Transactional
    public TeamDtos.TeamDto createTeam(UUID userId, TeamDtos.CreateTeamRequest req) {
        User owner = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        String trimmedName = req.name().trim();
        if (teamRepository.existsByOwnerUserIdAndNameIgnoreCase(userId, trimmedName)) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Bạn đã có đội bóng trùng tên này.");
        }

        Team team = teamRepository.save(Team.builder()
                .id(UUID.randomUUID())
                .ownerUserId(userId)
                .name(trimmedName)
                .district(req.district().trim())
                .level(req.level())
                .logoUrl(req.logoUrl())
                .active(true)
                .build());

        teamMemberRepository.save(TeamMember.builder()
                .id(UUID.randomUUID())
                .teamId(team.getId())
                .fullName(owner.getFullName())
                .phone(owner.getPhone())
                .jerseyNo(10)
                .build());

        return toDto(team, Optional.of(owner));
    }

    @Transactional
    public TeamDtos.TeamDto updateTeam(UUID userId, UUID teamId, TeamDtos.UpdateTeamRequest req) {
        Team team = getOwnedTeam(userId, teamId);
        Optional.ofNullable(req.name())
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .ifPresent(nextName -> {
                    if (!nextName.equalsIgnoreCase(team.getName())
                            && teamRepository.existsByOwnerUserIdAndNameIgnoreCase(userId, nextName)) {
                        throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Tên đội bóng đã tồn tại.");
                    }
                    team.setName(nextName);
                });
        Optional.ofNullable(req.district()).map(String::trim).filter(s -> !s.isBlank()).ifPresent(team::setDistrict);
        Optional.ofNullable(req.level()).ifPresent(team::setLevel);
        Optional.ofNullable(req.logoUrl()).ifPresent(team::setLogoUrl);
        teamRepository.save(team);

        return toDto(team, userRepository.findById(userId));
    }

    @Transactional
    public void deactivateTeam(UUID userId, UUID teamId) {
        Team team = getOwnedTeam(userId, teamId);
        if (teamRepository.existsActiveMatchForTeam(teamId)) {
            throw new BusinessException(
                    ErrorCode.VALIDATION_ERROR,
                    "Không thể tắt đội bóng đang có kèo mở, chờ cọc hoặc đã chốt."
            );
        }
        team.setActive(false);
        teamRepository.save(team);
    }

    @Transactional
    public TeamDtos.TeamDto addMember(UUID userId, UUID teamId, TeamDtos.AddMemberRequest req) {
        Team team = getOwnedTeam(userId, teamId);
        teamMemberRepository.save(TeamMember.builder()
                .id(UUID.randomUUID())
                .teamId(teamId)
                .fullName(req.fullName().trim())
                .phone(Optional.ofNullable(req.phone()).map(String::trim).orElse(null))
                .jerseyNo(req.jerseyNo())
                .build());

        return toDto(team, userRepository.findById(userId));
    }

    @Transactional
    public TeamDtos.TeamDto removeMember(UUID userId, UUID teamId, UUID memberId) {
        Team team = getOwnedTeam(userId, teamId);
        TeamMember member = teamMemberRepository.findById(memberId)
                .filter(m -> m.getTeamId().equals(teamId))
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        teamMemberRepository.delete(member);

        return toDto(team, userRepository.findById(userId));
    }

    private Team getOwnedTeam(UUID userId, UUID teamId) {
        Team team = teamRepository.findById(teamId)
                .filter(Team::isActive)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (!team.getOwnerUserId().equals(userId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        return team;
    }

    private TeamDtos.TeamDto toDto(Team team, Optional<User> ownerOpt) {
        List<TeamDtos.TeamMemberDto> members = teamMemberRepository.findByTeamIdOrderByCreatedAtAsc(team.getId())
                .stream()
                .map(m -> TeamDtos.TeamMemberDto.builder()
                        .id(m.getId())
                        .teamId(m.getTeamId())
                        .fullName(m.getFullName())
                        .phone(m.getPhone())
                        .jerseyNo(m.getJerseyNo())
                        .build())
                .toList();

        return TeamDtos.TeamDto.builder()
                .id(team.getId())
                .ownerUserId(team.getOwnerUserId())
                .name(team.getName())
                .district(team.getDistrict())
                .level(team.getLevel().name())
                .logoUrl(team.getLogoUrl())
                .isActive(team.isActive())
                .captainName(ownerOpt.map(User::getFullName).orElse(null))
                .captainPhone(ownerOpt.map(User::getPhone).orElse(null))
                .members(members)
                .build();
    }
}
