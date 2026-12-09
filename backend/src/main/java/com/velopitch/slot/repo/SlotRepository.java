package com.velopitch.slot.repo;

import com.velopitch.slot.domain.Slot;
import com.velopitch.slot.domain.SlotStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SlotRepository extends JpaRepository<Slot, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM Slot s WHERE s.id = :id")
    Optional<Slot> findByIdForUpdate(UUID id);

    List<Slot> findByPitchIdInAndStartAtBetweenOrderByStartAtAsc(
            Collection<UUID> pitchIds, Instant from, Instant to);

    List<Slot> findByPitchIdInOrderByStartAtAsc(Collection<UUID> pitchIds);

    Optional<Slot> findByPitchIdAndStartAtAndEndAt(UUID pitchId, Instant startAt, Instant endAt);

    Optional<Slot> findBySheetRowRef(String sheetRowRef);

    @Query("""
            SELECT COUNT(s) FROM Slot s
            WHERE s.pitchId IN :pitchIds
              AND s.status = :status
              AND s.startAt >= :from
              AND s.startAt <= :to
            """)
    long countByPitchIdsAndStatusInWindow(
            Collection<UUID> pitchIds, SlotStatus status, Instant from, Instant to);

    @Query("""
            SELECT MIN(s.price) FROM Slot s
            WHERE s.pitchId IN :pitchIds AND s.status <> 'CLOSED'
            """)
    Long findMinPriceByPitchIds(Collection<UUID> pitchIds);

    @Query("""
            SELECT MAX(s.price) FROM Slot s
            WHERE s.pitchId IN :pitchIds AND s.status <> 'CLOSED'
            """)
    Long findMaxPriceByPitchIds(Collection<UUID> pitchIds);
}
