package com.velopitch.payment.web;

import com.velopitch.payment.service.PaymentService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/webhooks")
@RequiredArgsConstructor
public class PayOsWebhookController {

    private final PaymentService paymentService;

    @SuppressWarnings("unchecked")
    @PostMapping("/payos")
    public Map<String, Object> receivePayOsWebhook(@RequestBody Map<String, Object> body) {
        Map<String, Object> data = body.get("data") instanceof Map<?, ?> m
                ? (Map<String, Object>) m
                : Map.of();
        String signature = body.get("signature") != null ? String.valueOf(body.get("signature")) : "";

        PaymentService.WebhookProcessResult res = paymentService.handlePayOsWebhook(body, data, signature);
        return Map.of(
                "success", true,
                "result", res.result(),
                "duplicate", res.duplicate()
        );
    }
}
