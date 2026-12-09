package com.velopitch.admin.web;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.common.service.AuditLogService;
import com.velopitch.identity.domain.OwnerProfile;
import com.velopitch.identity.domain.User;
import com.velopitch.identity.domain.UserRole;
import com.velopitch.identity.domain.UserStatus;
import com.velopitch.identity.repo.OwnerProfileRepository;
import com.velopitch.identity.repo.RefreshTokenRepository;
import com.velopitch.identity.repo.UserRepository;
import com.velopitch.identity.service.AuthService;
import com.velopitch.identity.web.AuthDtos;
import jakarta.servlet.http.HttpServletRequest;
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
@RequestMapping("/api/v1/admin/users")
@RequiredArgsConstructor
public class AdminUserController {

    private final UserRepository userRepository;
    private final OwnerProfileRepository ownerProfileRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final AuthService authService;
    private final AuditLogService auditLogService;

    public record LockUserRequest(String reason) {}

    @GetMapping
    @Transactional(readOnly = true)
    public List<AuthDtos.UserSummary> listUsers(@RequestParam(required = false) UserRole role,
                                                @RequestParam(required = false) UserStatus status) {
        return userRepository.findAll().stream()
                .filter(u -> role == null || u.getRole() == role)
                .filter(u -> status == null || u.getStatus() == status)
                .map(u -> {
                    Optional<OwnerProfile> profileOpt = u.getRole() == UserRole.OWNER
                            ? ownerProfileRepository.findById(u.getId())
                            : Optional.empty();
                    return authService.toSummary(u, profileOpt);
                })
                .toList();
    }

    @PostMapping("/{userId}/lock")
    @Transactional
    public AuthDtos.UserSummary lockUser(@PathVariable UUID userId,
                                         @RequestBody(required = false) LockUserRequest req,
                                         Authentication auth,
                                         HttpServletRequest httpReq) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        if (user.getRole() == UserRole.ADMIN) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Không thể khóa tài khoản Admin.");
        }
        String beforeStatus = user.getStatus().name();
        String reason = Optional.ofNullable(req)
                .map(LockUserRequest::reason)
                .map(String::trim)
                .filter(s -> !s.isBlank())
                .orElse("Khóa bởi quản trị viên");
        user.setStatus(UserStatus.LOCKED);
        user.setLockedReason(reason);
        userRepository.save(user);
        refreshTokenRepository.revokeAllActiveByUserId(userId, Instant.now());

        auditLogService.record(UUID.fromString(auth.getName()), "LOCK_USER", "USER", userId.toString(),
                Map.of("status", beforeStatus), Map.of("status", "LOCKED", "lockedReason", reason),
                httpReq.getRemoteAddr());

        return authService.toSummary(user, Optional.empty());
    }

    @PostMapping("/{userId}/unlock")
    @Transactional
    public AuthDtos.UserSummary unlockUser(@PathVariable UUID userId,
                                           Authentication auth,
                                           HttpServletRequest httpReq) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        String beforeStatus = user.getStatus().name();
        int beforeCancels = user.getConsecutiveCancels();

        user.setStatus(UserStatus.ACTIVE);
        user.setLockedReason(null);
        user.setConsecutiveCancels(0);
        user.setCancelWarnedAt(null);
        userRepository.save(user);

        auditLogService.record(UUID.fromString(auth.getName()), "UNLOCK_USER", "USER", userId.toString(),
                Map.of("status", beforeStatus, "consecutiveCancels", beforeCancels),
                Map.of("status", "ACTIVE", "consecutiveCancels", 0),
                httpReq.getRemoteAddr());

        return authService.toSummary(user, Optional.empty());
    }
}
