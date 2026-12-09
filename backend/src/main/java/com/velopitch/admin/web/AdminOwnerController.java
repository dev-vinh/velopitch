package com.velopitch.admin.web;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.common.service.AuditLogService;
import com.velopitch.identity.domain.ApprovalStatus;
import com.velopitch.identity.domain.OwnerProfile;
import com.velopitch.identity.domain.User;
import com.velopitch.identity.domain.UserStatus;
import com.velopitch.identity.repo.OwnerProfileRepository;
import com.velopitch.identity.repo.UserRepository;
import com.velopitch.notification.service.NotificationService;
import com.velopitch.points.service.PointsService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.Builder;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/owners")
@RequiredArgsConstructor
public class AdminOwnerController {

    private final OwnerProfileRepository ownerProfileRepository;
    private final UserRepository userRepository;
    private final PointsService pointsService;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    public record RejectOwnerRequest(@NotBlank String reason) {}

    @Builder
    public record OwnerApplicationDto(
            UUID userId,
            String fullName,
            String email,
            String phone,
            String businessName,
            String address,
            String taxCode,
            String approvalStatus,
            String rejectReason,
            Instant approvedAt,
            Instant createdAt
    ) {}

    @GetMapping
    public List<OwnerApplicationDto> listOwners(@RequestParam(defaultValue = "PENDING") ApprovalStatus status) {
        return ownerProfileRepository.findByApprovalStatusOrderByCreatedAtAsc(status).stream()
                .map(this::toDto)
                .toList();
    }

    @PostMapping("/{ownerUserId}/approve")
    @Transactional
    public OwnerApplicationDto approve(@PathVariable UUID ownerUserId,
                                       Authentication auth,
                                       HttpServletRequest httpReq) {
        OwnerProfile profile = ownerProfileRepository.findById(ownerUserId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        User user = userRepository.findById(ownerUserId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));

        String beforeStatus = profile.getApprovalStatus().name();
        UUID adminId = UUID.fromString(auth.getName());

        profile.setApprovalStatus(ApprovalStatus.APPROVED);
        profile.setRejectReason(null);
        profile.setApprovedBy(adminId);
        profile.setApprovedAt(Instant.now());
        user.setStatus(UserStatus.ACTIVE);

        userRepository.save(user);
        ownerProfileRepository.save(profile);

        // Grant initial 100 free monthly points immediately upon approval
        pointsService.grantMonthlyFreePointsForOwner(ownerUserId);

        notificationService.send(
                ownerUserId,
                "OWNER_APPROVED",
                "Hồ sơ Chủ sân đã được phê duyệt!",
                "Chúc mừng! Cơ sở " + profile.getBusinessName() + " đã được kích hoạt kèm 100 điểm miễn phí tháng đầu.",
                "/chu-san"
        );
        auditLogService.record(adminId, "APPROVE_OWNER", "OWNER_PROFILE", ownerUserId.toString(),
                Map.of("approvalStatus", beforeStatus), Map.of("approvalStatus", "APPROVED"),
                httpReq.getRemoteAddr());

        return toDto(profile);
    }

    @PostMapping("/{ownerUserId}/reject")
    @Transactional
    public OwnerApplicationDto reject(@PathVariable UUID ownerUserId,
                                      @Valid @RequestBody RejectOwnerRequest req,
                                      Authentication auth,
                                      HttpServletRequest httpReq) {
        OwnerProfile profile = ownerProfileRepository.findById(ownerUserId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));

        String beforeStatus = profile.getApprovalStatus().name();
        UUID adminId = UUID.fromString(auth.getName());

        profile.setApprovalStatus(ApprovalStatus.REJECTED);
        profile.setRejectReason(req.reason().trim());
        ownerProfileRepository.save(profile);

        notificationService.send(
                ownerUserId,
                "OWNER_REJECTED",
                "Hồ sơ Chủ sân chưa được duyệt",
                "Lý do: " + profile.getRejectReason(),
                "/chu-san"
        );
        auditLogService.record(adminId, "REJECT_OWNER", "OWNER_PROFILE", ownerUserId.toString(),
                Map.of("approvalStatus", beforeStatus),
                Map.of("approvalStatus", "REJECTED", "rejectReason", profile.getRejectReason()),
                httpReq.getRemoteAddr());

        return toDto(profile);
    }

    private OwnerApplicationDto toDto(OwnerProfile p) {
        Optional<User> userOpt = userRepository.findById(p.getUserId());
        return OwnerApplicationDto.builder()
                .userId(p.getUserId())
                .fullName(userOpt.map(User::getFullName).orElse(""))
                .email(userOpt.map(User::getEmail).orElse(""))
                .phone(userOpt.map(User::getPhone).orElse(""))
                .businessName(p.getBusinessName())
                .address(p.getAddress())
                .taxCode(p.getTaxCode())
                .approvalStatus(p.getApprovalStatus().name())
                .rejectReason(p.getRejectReason())
                .approvedAt(p.getApprovedAt())
                .createdAt(p.getCreatedAt())
                .build();
    }
}
