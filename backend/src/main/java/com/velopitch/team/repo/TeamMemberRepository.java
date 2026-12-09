package com.velopitch.team.repo;

import com.velopitch.team.domain.TeamMember;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface TeamMemberRepository extends JpaRepository<TeamMember, UUID> {
    List<TeamMember> findByTeamIdOrderByCreatedAtAsc(UUID teamId);
}
