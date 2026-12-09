package com.velopitch.payment.web;

import com.velopitch.payment.service.PaymentService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/v1/webhooks")
@RequiredArgsConstructor
public class PayOsWebhookController {

    private final PaymentService paymentService;

    @SuppressWarnings("unchecked")
    @PostMapping("/payos")
    public Map<String, Object> receivePayOsWebhook(@RequestBody Map<String, Object> body) {
        Map<String, Object> data = Optional.ofNullable(body.get("data"))
                .filter(Map.class::isInstance)
                .map(m -> (Map<String, Object>) m)
                .orElse(Map.of());
        String signature = Optional.ofNullable(body.get("signature"))
                .map(String::valueOf)
                .orElse("");

        PaymentService.WebhookProcessResult res = paymentService.handlePayOsWebhook(body, data, signature);
        return Map.of(
                "success", true,
                "result", res.result(),
                "duplicate", res.duplicate()
        );
    }
}
