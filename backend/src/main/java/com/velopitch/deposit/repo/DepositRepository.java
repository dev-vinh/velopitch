package com.velopitch.deposit.repo;

import com.velopitch.deposit.domain.Deposit;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DepositRepository extends JpaRepository<Deposit, UUID> {
    List<Deposit> findByMatchId(UUID matchId);

    Optional<Deposit> findByMatchIdAndTeamId(UUID matchId, UUID teamId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM Deposit d WHERE d.id = :id")
    Optional<Deposit> findByIdForUpdate(UUID id);
}
