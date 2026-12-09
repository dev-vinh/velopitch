package com.velopitch.identity.service;

import com.velopitch.common.config.JwtProperties;
import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.identity.domain.*;
import com.velopitch.identity.repo.OwnerProfileRepository;
import com.velopitch.identity.repo.RefreshTokenRepository;
import com.velopitch.identity.repo.UserRepository;
import com.velopitch.identity.web.AuthDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuthService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final OwnerProfileRepository ownerProfileRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final JwtProperties jwtProperties;
    private final LoginAttemptService loginAttemptService;

    @Transactional
    public AuthDtos.AuthResult register(AuthDtos.RegisterRequest req, String userAgent) {
        if (req.role() == UserRole.ADMIN) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Không thể tự đăng ký vai trò quản trị.");
        }
        if (userRepository.existsByEmailIgnoreCase(req.email())) {
            throw new BusinessException(ErrorCode.EMAIL_ALREADY_EXISTS);
        }

        User user = User.builder()
                .id(UUID.randomUUID())
                .email(req.email().trim().toLowerCase())
                .passwordHash(passwordEncoder.encode(req.password()))
                .fullName(req.fullName().trim())
                .phone(trimOrNull(req.phone()))
                .role(req.role())
                .status(req.role() == UserRole.OWNER ? UserStatus.PENDING : UserStatus.ACTIVE)
                .build();
        userRepository.save(user);

        Optional<OwnerProfile> profile = Optional.empty();
        if (req.role() == UserRole.OWNER) {
            String businessName = trimOrEmpty(req.businessName());
            String address = trimOrEmpty(req.address());
            if (businessName.isEmpty() || address.isEmpty()) {
                throw new BusinessException(ErrorCode.VALIDATION_ERROR,
                        "Chủ sân bắt buộc nhập tên cơ sở và địa chỉ.");
            }
            OwnerProfile savedProfile = ownerProfileRepository.save(OwnerProfile.builder()
                    .userId(user.getId())
                    .businessName(businessName)
                    .address(address)
                    .approvalStatus(ApprovalStatus.PENDING)
                    .build());
            profile = Optional.of(savedProfile);
        }

        return buildAuthResult(user, profile, userAgent);
    }

    @Transactional
    public AuthDtos.AuthResult login(AuthDtos.LoginRequest req, String ip, String userAgent) {
        loginAttemptService.checkNotBlocked(req.email(), ip);

        User user = userRepository.findByEmailIgnoreCase(req.email().trim())
                .filter(u -> passwordEncoder.matches(req.password(), u.getPasswordHash()))
                .orElseThrow(() -> {
                    loginAttemptService.recordFailure(req.email(), ip);
                    return new BusinessException(ErrorCode.UNAUTHENTICATED, "Email hoặc mật khẩu không đúng.");
                });

        if (user.getStatus() == UserStatus.LOCKED) {
            String message = Optional.ofNullable(user.getLockedReason())
                    .map(reason -> "Tài khoản đang bị khóa: " + reason)
                    .orElse(ErrorCode.ACCOUNT_LOCKED.getDefaultMessage());
            throw new BusinessException(ErrorCode.ACCOUNT_LOCKED, message);
        }

        loginAttemptService.recordSuccess(req.email(), ip);
        return buildAuthResult(user, findOwnerProfile(user), userAgent);
    }

    /**
     * Rotates the httpOnly refresh_token cookie.
     * Detects token reuse: if a previously revoked token is presented, revokes ALL active tokens for that user.
     * Uses noRollbackFor = BusinessException so security revocations commit even when returning 401.
     */
    @Transactional(noRollbackFor = BusinessException.class)
    public AuthDtos.AuthResult refresh(String rawRefreshToken, String userAgent) {
        String token = Optional.ofNullable(rawRefreshToken)
                .filter(s -> !s.isBlank())
                .orElseThrow(() -> new BusinessException(ErrorCode.TOKEN_EXPIRED, "Thiếu refresh token."));

        RefreshToken existing = refreshTokenRepository.findByTokenHash(sha256Hex(token))
                .orElseThrow(() -> new BusinessException(ErrorCode.TOKEN_EXPIRED, "Phiên đăng nhập không hợp lệ."));

        Instant now = Instant.now();
        if (existing.getRevokedAt() != null) {
            refreshTokenRepository.revokeAllActiveByUserId(existing.getUserId(), now);
            throw new BusinessException(ErrorCode.TOKEN_EXPIRED, "Phát hiện phiên bất thường, vui lòng đăng nhập lại.");
        }
        if (existing.getExpiresAt().isBefore(now)) {
            existing.setRevokedAt(now);
            refreshTokenRepository.save(existing);
            throw new BusinessException(ErrorCode.TOKEN_EXPIRED);
        }

        User user = userRepository.findById(existing.getUserId())
                .orElseThrow(() -> new BusinessException(ErrorCode.TOKEN_EXPIRED));
        if (user.getStatus() == UserStatus.LOCKED) {
            refreshTokenRepository.revokeAllActiveByUserId(user.getId(), now);
            throw new BusinessException(ErrorCode.ACCOUNT_LOCKED);
        }

        existing.setRevokedAt(now);
        refreshTokenRepository.save(existing);

        return buildAuthResult(user, findOwnerProfile(user), userAgent);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        Optional.ofNullable(rawRefreshToken)
                .filter(s -> !s.isBlank())
                .map(AuthService::sha256Hex)
                .flatMap(refreshTokenRepository::findByTokenHash)
                .filter(rt -> rt.getRevokedAt() == null)
                .ifPresent(rt -> {
                    rt.setRevokedAt(Instant.now());
                    refreshTokenRepository.save(rt);
                });
    }

    @Transactional(readOnly = true)
    public AuthDtos.UserSummary getMe(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        return toSummary(user, findOwnerProfile(user));
    }

    @Transactional
    public AuthDtos.UserSummary updateProfile(UUID userId, AuthDtos.UpdateProfileRequest req) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        user.setFullName(req.fullName().trim());
        user.setPhone(trimOrNull(req.phone()));
        userRepository.save(user);
        return toSummary(user, findOwnerProfile(user));
    }

    public AuthDtos.UserSummary toSummary(User u, Optional<OwnerProfile> profileOpt) {
        return AuthDtos.UserSummary.builder()
                .id(u.getId())
                .email(u.getEmail())
                .fullName(u.getFullName())
                .phone(u.getPhone())
                .role(u.getRole().name())
                .status(u.getStatus().name())
                .lockedReason(u.getLockedReason())
                .consecutiveCancels(u.getConsecutiveCancels())
                .ownerApprovalStatus(profileOpt.map(p -> p.getApprovalStatus().name()).orElse(null))
                .businessName(profileOpt.map(OwnerProfile::getBusinessName).orElse(null))
                .businessAddress(profileOpt.map(OwnerProfile::getAddress).orElse(null))
                .createdAt(u.getCreatedAt())
                .build();
    }

    private Optional<OwnerProfile> findOwnerProfile(User user) {
        return user.getRole() == UserRole.OWNER
                ? ownerProfileRepository.findById(user.getId())
                : Optional.empty();
    }

    private AuthDtos.AuthResult buildAuthResult(User user, Optional<OwnerProfile> profile, String userAgent) {
        String rawRefresh = issueRefreshToken(user.getId(), userAgent);
        AuthDtos.AuthResponse response = AuthDtos.AuthResponse.builder()
                .accessToken(jwtService.generateAccessToken(user))
                .user(toSummary(user, profile))
                .build();
        return AuthDtos.AuthResult.builder()
                .response(response)
                .rawRefreshToken(rawRefresh)
                .build();
    }

    private String issueRefreshToken(UUID userId, String userAgent) {
        byte[] bytes = new byte[48];
        SECURE_RANDOM.nextBytes(bytes);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);

        String trimmedAgent = Optional.ofNullable(userAgent)
                .map(ua -> ua.length() > 250 ? ua.substring(0, 250) : ua)
                .orElse(null);

        RefreshToken entity = RefreshToken.builder()
                .id(UUID.randomUUID())
                .userId(userId)
                .tokenHash(sha256Hex(raw))
                .expiresAt(Instant.now().plus(jwtProperties.getRefreshTtlDays(), ChronoUnit.DAYS))
                .userAgent(trimmedAgent)
                .build();
        refreshTokenRepository.save(entity);
        return raw;
    }

    private static String trimOrNull(String value) {
        return Optional.ofNullable(value).map(String::trim).filter(s -> !s.isEmpty()).orElse(null);
    }

    private static String trimOrEmpty(String value) {
        return Optional.ofNullable(value).map(String::trim).orElse("");
    }

    public static String sha256Hex(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
