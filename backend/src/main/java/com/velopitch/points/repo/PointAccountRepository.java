package com.velopitch.points.repo;

import com.velopitch.points.domain.PointAccount;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;
import java.util.UUID;

public interface PointAccountRepository extends JpaRepository<PointAccount, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM PointAccount p WHERE p.ownerUserId = :ownerUserId")
    Optional<PointAccount> findByOwnerUserIdForUpdate(UUID ownerUserId);
}
