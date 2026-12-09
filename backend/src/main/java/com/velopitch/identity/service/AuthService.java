package com.velopitch.identity.service;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.identity.domain.*;
import com.velopitch.identity.repo.OwnerProfileRepository;
import com.velopitch.identity.repo.UserRepository;
import com.velopitch.identity.web.AuthDtos;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuthService {

    private final UserRepository userRepository;
    private final OwnerProfileRepository ownerProfileRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    @Transactional
    public AuthDtos.AuthResponse register(AuthDtos.RegisterRequest req) {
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
        user.setPhone(req.phone());
        user.setRole(req.role());
        user.setStatus(req.role() == UserRole.OWNER ? UserStatus.PENDING : UserStatus.ACTIVE);
        userRepository.save(user);

        if (req.role() == UserRole.OWNER) {
            if (req.businessName() == null || req.businessName().isBlank()
                    || req.address() == null || req.address().isBlank()) {
                throw new BusinessException(ErrorCode.VALIDATION_ERROR,
                        "Chủ sân bắt buộc nhập tên cơ sở và địa chỉ.");
            }
            OwnerProfile profile = new OwnerProfile();
            profile.setUserId(user.getId());
            profile.setBusinessName(req.businessName().trim());
            profile.setAddress(req.address().trim());
            profile.setApprovalStatus(ApprovalStatus.PENDING);
            ownerProfileRepository.save(profile);
        }

        return new AuthDtos.AuthResponse(jwtService.generateAccessToken(user), toSummary(user));
    }

    @Transactional(readOnly = true)
    public AuthDtos.AuthResponse login(AuthDtos.LoginRequest req) {
        User user = userRepository.findByEmailIgnoreCase(req.email())
                .orElseThrow(() -> new BusinessException(ErrorCode.UNAUTHENTICATED, "Email hoặc mật khẩu không đúng."));

        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new BusinessException(ErrorCode.UNAUTHENTICATED, "Email hoặc mật khẩu không đúng.");
        }
        return new AuthDtos.AuthResponse(jwtService.generateAccessToken(user), toSummary(user));
    }

    @Transactional(readOnly = true)
    public AuthDtos.UserSummary getMe(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        return toSummary(user);
    }

    private AuthDtos.UserSummary toSummary(User u) {
        return new AuthDtos.UserSummary(
                u.getId(), u.getEmail(), u.getFullName(),
                u.getRole().name(), u.getStatus().name(), u.getConsecutiveCancels()
        );
    }
}
