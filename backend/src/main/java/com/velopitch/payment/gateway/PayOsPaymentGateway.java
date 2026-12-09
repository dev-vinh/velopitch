package com.velopitch.payment.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.velopitch.common.config.AppProperties;
import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.function.client.WebClient;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

@Slf4j
@Component
@RequiredArgsConstructor
public class PayOsPaymentGateway implements PaymentGateway {

    private final AppProperties appProperties;
    private final WebClient webClient = WebClient.builder().build();

    @Override
    public String gatewayName() {
        return "PAYOS";
    }

    @Override
    public CreateQrResult createQrPayment(CreateQrRequest req) {
        String orderCodeStr = String.valueOf(req.numericOrderCode());
        Optional<String> clientIdOpt = Optional.ofNullable(appProperties.getPayment().getPayosClientId()).filter(s -> !s.isBlank());
        Optional<String> apiKeyOpt = Optional.ofNullable(appProperties.getPayment().getPayosApiKey()).filter(s -> !s.isBlank());

        if (clientIdOpt.isPresent() && apiKeyOpt.isPresent()) {
            try {
                Map<String, Object> signFields = new LinkedHashMap<>();
                signFields.put("amount", req.amount());
                signFields.put("cancelUrl", req.cancelUrl());
                signFields.put("description", req.description());
                signFields.put("orderCode", req.numericOrderCode());
                signFields.put("returnUrl", req.returnUrl());

                Map<String, Object> body = new LinkedHashMap<>(signFields);
                body.put("expiredAt", req.expiresAt().getEpochSecond());
                body.put("signature", signData(signFields));

                Optional<JsonNode> okData = Optional.ofNullable(webClient.post()
                                .uri(appProperties.getPayment().getPayosBaseUrl() + "/v2/payment-requests")
                                .header("x-client-id", clientIdOpt.get())
                                .header("x-api-key", apiKeyOpt.get())
                                .contentType(MediaType.APPLICATION_JSON)
                                .bodyValue(body)
                                .retrieve()
                                .bodyToMono(JsonNode.class)
                                .block())
                        .filter(res -> "00".equals(res.path("code").asText()))
                        .map(res -> res.path("data"));

                if (okData.isPresent()) {
                    JsonNode data = okData.get();
                    return CreateQrResult.builder()
                            .gatewayOrderCode(orderCodeStr)
                            .qrPayload(data.path("qrCode").asText())
                            .checkoutUrl(data.path("checkoutUrl").asText())
                            .build();
                }
                throw new BusinessException(ErrorCode.INTERNAL_ERROR,
                        "PayOS không trả về mã VietQR hợp lệ. Vui lòng thử lại sau.");
            } catch (BusinessException ex) {
                throw ex;
            } catch (Exception ex) {
                log.error("PayOS API call failed for orderCode={}: {}", orderCodeStr, ex.getMessage());
                throw new BusinessException(ErrorCode.INTERNAL_ERROR,
                        "Không thể kết nối cổng thanh toán PayOS lúc này. Vui lòng thử lại sau.");
            }
        }

        String qrPayload = "00020101021238570010A000000727012700069704220113VELOPITCH"
                + "5303704540" + req.amount()
                + "5802VN62" + String.format("%02d", Math.min(99, req.description().length())) + req.description()
                + "6304" + orderCodeStr.substring(Math.max(0, orderCodeStr.length() - 4));
        return CreateQrResult.builder()
                .gatewayOrderCode(orderCodeStr)
                .qrPayload(qrPayload)
                .checkoutUrl(appProperties.getBaseUrl() + "/payos-checkout/" + orderCodeStr)
                .build();
    }

    @Override
    public boolean verifyWebhookSignature(Map<String, Object> data, String signature) {
        if (data == null || signature == null || signature.isBlank()) {
            return false;
        }
        String expected = signData(data);
        return MessageDigest.isEqual(
                expected.toLowerCase().getBytes(StandardCharsets.UTF_8),
                signature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }

    @Override
    public String signData(Map<String, Object> data) {
        TreeMap<String, Object> sorted = new TreeMap<>(data);
        StringBuilder sb = new StringBuilder();
        boolean first = true;
        for (Map.Entry<String, Object> entry : sorted.entrySet()) {
            if (!first) sb.append('&');
            first = false;
            String strVal = Optional.ofNullable(entry.getValue())
                    .map(String::valueOf)
                    .filter(s -> !"null".equals(s) && !"undefined".equals(s))
                    .orElse("");
            sb.append(entry.getKey()).append('=').append(strVal);
        }
        return hmacSha256Hex(sb.toString(), appProperties.getPayment().getPayosChecksumKey());
    }

    private String hmacSha256Hex(String message, String secret) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] raw = mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(raw);
        } catch (Exception e) {
            throw new IllegalStateException("HMAC-SHA256 calculation failed", e);
        }
    }
}
