package com.velopitch.match.repo;

import com.velopitch.match.domain.Match;
import com.velopitch.match.domain.MatchStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MatchRepository extends JpaRepository<Match, UUID> {

    Optional<Match> findByCodeIgnoreCase(String code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT m FROM Match m WHERE m.id = :id")
    Optional<Match> findByIdForUpdate(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT m FROM Match m WHERE UPPER(m.code) = UPPER(:code)")
    Optional<Match> findByCodeForUpdate(String code);

    List<Match> findAllByOrderByCreatedAtDesc();

    List<Match> findByStatusOrderByCreatedAtDesc(MatchStatus status);

    List<Match> findByStatusAndOpenExpiresAtBefore(MatchStatus status, Instant now);

    List<Match> findByStatusAndPayDeadlineAtBefore(MatchStatus status, Instant now);

    List<Match> findBySlotIdInOrderByCreatedAtDesc(Collection<UUID> slotIds);

    @Query("""
            SELECT m FROM Match m
            JOIN Slot s ON s.id = m.slotId
            WHERE m.status = 'CONFIRMED'
              AND s.endAt <= :cutoffEndAt
            """)
    List<Match> findConfirmedMatchesEndedBefore(Instant cutoffEndAt);
}
