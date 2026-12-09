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
                .map(t -> toDto(t, owner))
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

        Team team = new Team();
        team.setId(UUID.randomUUID());
        team.setOwnerUserId(userId);
        team.setName(trimmedName);
        team.setDistrict(req.district().trim());
        team.setLevel(req.level());
        team.setLogoUrl(req.logoUrl());
        team.setActive(true);
        teamRepository.save(team);

        TeamMember captain = new TeamMember();
        captain.setId(UUID.randomUUID());
        captain.setTeamId(team.getId());
        captain.setFullName(owner.getFullName());
        captain.setPhone(owner.getPhone());
        captain.setJerseyNo(10);
        teamMemberRepository.save(captain);

        return toDto(team, owner);
    }

    @Transactional
    public TeamDtos.TeamDto updateTeam(UUID userId, UUID teamId, TeamDtos.UpdateTeamRequest req) {
        Team team = getOwnedTeam(userId, teamId);
        if (req.name() != null && !req.name().isBlank()) {
            String nextName = req.name().trim();
            if (!nextName.equalsIgnoreCase(team.getName())
                    && teamRepository.existsByOwnerUserIdAndNameIgnoreCase(userId, nextName)) {
                throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Tên đội bóng đã tồn tại.");
            }
            team.setName(nextName);
        }
        if (req.district() != null && !req.district().isBlank()) {
            team.setDistrict(req.district().trim());
        }
        if (req.level() != null) {
            team.setLevel(req.level());
        }
        if (req.logoUrl() != null) {
            team.setLogoUrl(req.logoUrl());
        }
        teamRepository.save(team);

        User owner = userRepository.findById(userId).orElse(null);
        return toDto(team, owner);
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
        TeamMember member = new TeamMember();
        member.setId(UUID.randomUUID());
        member.setTeamId(teamId);
        member.setFullName(req.fullName().trim());
        member.setPhone(req.phone() != null ? req.phone().trim() : null);
        member.setJerseyNo(req.jerseyNo());
        teamMemberRepository.save(member);

        User owner = userRepository.findById(userId).orElse(null);
        return toDto(team, owner);
    }

    @Transactional
    public TeamDtos.TeamDto removeMember(UUID userId, UUID teamId, UUID memberId) {
        Team team = getOwnedTeam(userId, teamId);
        TeamMember member = teamMemberRepository.findById(memberId)
                .filter(m -> m.getTeamId().equals(teamId))
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        teamMemberRepository.delete(member);

        User owner = userRepository.findById(userId).orElse(null);
        return toDto(team, owner);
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

    private TeamDtos.TeamDto toDto(Team team, User owner) {
        List<TeamDtos.TeamMemberDto> members = teamMemberRepository.findByTeamIdOrderByCreatedAtAsc(team.getId())
                .stream()
                .map(m -> new TeamDtos.TeamMemberDto(
                        m.getId(), m.getTeamId(), m.getFullName(), m.getPhone(), m.getJerseyNo()))
                .toList();
        return new TeamDtos.TeamDto(
                team.getId(),
                team.getOwnerUserId(),
                team.getName(),
                team.getDistrict(),
                team.getLevel().name(),
                team.getLogoUrl(),
                team.isActive(),
                owner != null ? owner.getFullName() : null,
                owner != null ? owner.getPhone() : null,
                members
        );
    }
}
