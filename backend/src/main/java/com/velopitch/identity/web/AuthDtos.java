package com.velopitch.identity.web;

import com.velopitch.identity.domain.UserRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public final class AuthDtos {

    public record RegisterRequest(
            @NotBlank @Email String email,
            @NotBlank @Size(min = 8, max = 100) String password,
            @NotBlank @Size(max = 150) String fullName,
            @Size(max = 30) String phone,
            @NotNull UserRole role,
            String businessName,
            String address
    ) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {}

    public record UpdateProfileRequest(
            @NotBlank @Size(max = 150) String fullName,
            @Size(max = 30) String phone
    ) {}

    public record AuthResponse(
            String accessToken,
            UserSummary user
    ) {}

    public record AuthResult(
            AuthResponse response,
            String rawRefreshToken
    ) {}

    public record UserSummary(
            UUID id,
            String email,
            String fullName,
            String phone,
            String role,
            String status,
            String lockedReason,
            int consecutiveCancels,
            String ownerApprovalStatus,
            String businessName,
            String businessAddress,
            Instant createdAt
    ) {}
}
