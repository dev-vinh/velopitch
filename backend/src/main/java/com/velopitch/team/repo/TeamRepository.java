package com.velopitch.team.repo;

import com.velopitch.team.domain.Team;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

public interface TeamRepository extends JpaRepository<Team, UUID> {
    List<Team> findByOwnerUserIdAndActiveTrueOrderByCreatedAtDesc(UUID ownerUserId);

    boolean existsByOwnerUserIdAndNameIgnoreCase(UUID ownerUserId, String name);

    @Query(value = """
            SELECT EXISTS(
                SELECT 1 FROM matches
                WHERE (team_a_id = :teamId OR team_b_id = :teamId)
                  AND status IN ('OPEN', 'MATCHED', 'CONFIRMED')
            )
            """, nativeQuery = true)
    boolean existsActiveMatchForTeam(UUID teamId);
}
