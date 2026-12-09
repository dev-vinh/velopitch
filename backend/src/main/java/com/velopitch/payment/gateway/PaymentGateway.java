package com.velopitch.payment.gateway;

import java.time.Instant;
import java.util.Map;

/**
 * Abstraction for Vietnamese VietQR payment gateways (PayOS primary, SePay fallback).
 */
public interface PaymentGateway {

    String gatewayName();

    record CreateQrRequest(
            long numericOrderCode,
            long amount,
            String description,
            Instant expiresAt,
            String returnUrl,
            String cancelUrl
    ) {}

    record CreateQrResult(
            String gatewayOrderCode,
            String qrPayload,
            String checkoutUrl
    ) {}

    CreateQrResult createQrPayment(CreateQrRequest request);

    boolean verifyWebhookSignature(Map<String, Object> data, String signature);

    String signData(Map<String, Object> data);
}
