package com.velopitch.identity.repo;

import com.velopitch.identity.domain.ApprovalStatus;
import com.velopitch.identity.domain.OwnerProfile;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface OwnerProfileRepository extends JpaRepository<OwnerProfile, UUID> {
    List<OwnerProfile> findByApprovalStatusOrderByCreatedAtAsc(ApprovalStatus status);
}
