package com.velopitch.admin.web;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.identity.domain.ApprovalStatus;
import com.velopitch.identity.domain.OwnerProfile;
import com.velopitch.identity.domain.User;
import com.velopitch.identity.domain.UserStatus;
import com.velopitch.identity.repo.OwnerProfileRepository;
import com.velopitch.identity.repo.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/owners")
@RequiredArgsConstructor
public class AdminOwnerController {

    private final OwnerProfileRepository ownerProfileRepository;
    private final UserRepository userRepository;

    @GetMapping
    public List<OwnerProfile> listOwners(@RequestParam(defaultValue = "PENDING") ApprovalStatus status) {
        return ownerProfileRepository.findByApprovalStatusOrderByCreatedAtAsc(status);
    }

    @PostMapping("/{ownerUserId}/approve")
    @Transactional
    public OwnerProfile approve(@PathVariable UUID ownerUserId, Authentication auth) {
        OwnerProfile profile = ownerProfileRepository.findById(ownerUserId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        User user = userRepository.findById(ownerUserId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));

        profile.setApprovalStatus(ApprovalStatus.APPROVED);
        profile.setApprovedBy(UUID.fromString(auth.getName()));
        profile.setApprovedAt(Instant.now());
        user.setStatus(UserStatus.ACTIVE);

        userRepository.save(user);
        return ownerProfileRepository.save(profile);
    }
}
