package com.velopitch.deposit.web;

import com.velopitch.deposit.domain.PaymentMethod;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.util.UUID;

public final class DepositDtos {

    public record PayDepositRequest(
            @NotNull PaymentMethod method
    ) {}

    public record QrDepositResponse(
            UUID paymentRequestId,
            String matchCode,
            String teamSide,
            long amount,
            String transferNote,
            String gatewayOrderCode,
            String qrPayload,
            String checkoutUrl,
            Instant expiresAt,
            Instant serverTime
    ) {}
}
