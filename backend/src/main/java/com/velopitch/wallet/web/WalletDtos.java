package com.velopitch.wallet.web;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

import lombok.Builder;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class WalletDtos {

    public record CreateWithdrawalRequest(
            @Min(50000) long amount,
            @NotBlank String bankInfo
    ) {}

    @Builder
    public record WalletTransactionDto(
            UUID id,
            String kind,
            long amount,
            String description,
            String matchCode,
            Instant createdAt
    ) {}

    @Builder
    public record WithdrawalDto(
            UUID id,
            UUID userId,
            String userName,
            String userEmail,
            long amount,
            String bankInfo,
            String status,
            String note,
            Instant handledAt,
            Instant createdAt
    ) {}

    @Builder
    public record WalletSummaryDto(
            long balance,
            List<WalletTransactionDto> transactions,
            List<WithdrawalDto> withdrawals
    ) {}
}
