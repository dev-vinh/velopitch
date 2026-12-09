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

        User user = new User();
        user.setId(UUID.randomUUID());
        user.setEmail(req.email().trim().toLowerCase());
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setFullName(req.fullName().trim());
        user.setPhone(req.phone() != null ? req.phone().trim() : null);
        user.setRole(req.role());
        user.setStatus(req.role() == UserRole.OWNER ? UserStatus.PENDING : UserStatus.ACTIVE);
        userRepository.save(user);

        OwnerProfile profile = null;
        if (req.role() == UserRole.OWNER) {
            if (req.businessName() == null || req.businessName().isBlank()
                    || req.address() == null || req.address().isBlank()) {
                throw new BusinessException(ErrorCode.VALIDATION_ERROR,
                        "Chủ sân bắt buộc nhập tên cơ sở và địa chỉ.");
            }
            profile = new OwnerProfile();
            profile.setUserId(user.getId());
            profile.setBusinessName(req.businessName().trim());
            profile.setAddress(req.address().trim());
            profile.setApprovalStatus(ApprovalStatus.PENDING);
            ownerProfileRepository.save(profile);
        }

        String rawRefresh = issueRefreshToken(user.getId(), userAgent);
        AuthDtos.AuthResponse response = new AuthDtos.AuthResponse(
                jwtService.generateAccessToken(user),
                toSummary(user, profile)
        );
        return new AuthDtos.AuthResult(response, rawRefresh);
    }

    @Transactional
    public AuthDtos.AuthResult login(AuthDtos.LoginRequest req, String ip, String userAgent) {
        loginAttemptService.checkNotBlocked(req.email(), ip);

        Optional<User> userOpt = userRepository.findByEmailIgnoreCase(req.email().trim());
        if (userOpt.isEmpty() || !passwordEncoder.matches(req.password(), userOpt.get().getPasswordHash())) {
            loginAttemptService.recordFailure(req.email(), ip);
            throw new BusinessException(ErrorCode.UNAUTHENTICATED, "Email hoặc mật khẩu không đúng.");
        }

        User user = userOpt.get();
        if (user.getStatus() == UserStatus.LOCKED) {
            throw new BusinessException(ErrorCode.ACCOUNT_LOCKED,
                    user.getLockedReason() != null
                            ? "Tài khoản đang bị khóa: " + user.getLockedReason()
                            : ErrorCode.ACCOUNT_LOCKED.getDefaultMessage());
        }

        loginAttemptService.recordSuccess(req.email(), ip);
        String rawRefresh = issueRefreshToken(user.getId(), userAgent);
        OwnerProfile profile = user.getRole() == UserRole.OWNER
                ? ownerProfileRepository.findById(user.getId()).orElse(null)
                : null;
        AuthDtos.AuthResponse response = new AuthDtos.AuthResponse(
                jwtService.generateAccessToken(user),
                toSummary(user, profile)
        );
        return new AuthDtos.AuthResult(response, rawRefresh);
    }

    /**
     * Rotates the httpOnly refresh_token cookie.
     * Detects token reuse: if a previously revoked token is presented, revokes ALL active tokens for that user.
     * Uses noRollbackFor = BusinessException so security revocations commit even when returning 401.
     */
    @Transactional(noRollbackFor = BusinessException.class)
    public AuthDtos.AuthResult refresh(String rawRefreshToken, String userAgent) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            throw new BusinessException(ErrorCode.TOKEN_EXPIRED, "Thiếu refresh token.");
        }
        String hash = sha256Hex(rawRefreshToken);
        RefreshToken existing = refreshTokenRepository.findByTokenHash(hash)
                .orElseThrow(() -> new BusinessException(ErrorCode.TOKEN_EXPIRED, "Phiên đăng nhập không hợp lệ."));

        Instant now = Instant.now();
        if (existing.getRevokedAt() != null) {
            // Reuse detected: invalidate entire family for safety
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

        String newRawRefresh = issueRefreshToken(user.getId(), userAgent);
        OwnerProfile profile = user.getRole() == UserRole.OWNER
                ? ownerProfileRepository.findById(user.getId()).orElse(null)
                : null;

        AuthDtos.AuthResponse response = new AuthDtos.AuthResponse(
                jwtService.generateAccessToken(user),
                toSummary(user, profile)
        );
        return new AuthDtos.AuthResult(response, newRawRefresh);
    }

    @Transactional
    public void logout(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank()) {
            return;
        }
        String hash = sha256Hex(rawRefreshToken);
        refreshTokenRepository.findByTokenHash(hash).ifPresent(rt -> {
            if (rt.getRevokedAt() == null) {
                rt.setRevokedAt(Instant.now());
                refreshTokenRepository.save(rt);
            }
        });
    }

    @Transactional(readOnly = true)
    public AuthDtos.UserSummary getMe(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        OwnerProfile profile = user.getRole() == UserRole.OWNER
                ? ownerProfileRepository.findById(userId).orElse(null)
                : null;
        return toSummary(user, profile);
    }

    @Transactional
    public AuthDtos.UserSummary updateProfile(UUID userId, AuthDtos.UpdateProfileRequest req) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        user.setFullName(req.fullName().trim());
        user.setPhone(req.phone() != null ? req.phone().trim() : null);
        userRepository.save(user);

        OwnerProfile profile = user.getRole() == UserRole.OWNER
                ? ownerProfileRepository.findById(userId).orElse(null)
                : null;
        return toSummary(user, profile);
    }

    public AuthDtos.UserSummary toSummary(User u, OwnerProfile profile) {
        return new AuthDtos.UserSummary(
                u.getId(),
                u.getEmail(),
                u.getFullName(),
                u.getPhone(),
                u.getRole().name(),
                u.getStatus().name(),
                u.getLockedReason(),
                u.getConsecutiveCancels(),
                profile != null ? profile.getApprovalStatus().name() : null,
                profile != null ? profile.getBusinessName() : null,
                profile != null ? profile.getAddress() : null,
                u.getCreatedAt()
        );
    }

    private String issueRefreshToken(UUID userId, String userAgent) {
        byte[] bytes = new byte[48];
        SECURE_RANDOM.nextBytes(bytes);
        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);

        RefreshToken entity = new RefreshToken();
        entity.setId(UUID.randomUUID());
        entity.setUserId(userId);
        entity.setTokenHash(sha256Hex(raw));
        entity.setExpiresAt(Instant.now().plus(jwtProperties.getRefreshTtlDays(), ChronoUnit.DAYS));
        entity.setUserAgent(userAgent != null && userAgent.length() > 250 ? userAgent.substring(0, 250) : userAgent);
        refreshTokenRepository.save(entity);
        return raw;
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
