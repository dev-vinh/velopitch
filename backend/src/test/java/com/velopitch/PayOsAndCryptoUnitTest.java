package com.velopitch;

import com.velopitch.common.config.AppProperties;
import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.identity.service.LoginAttemptService;
import com.velopitch.payment.gateway.PayOsPaymentGateway;
import com.velopitch.sheetsync.service.TokenCryptoService;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.data.redis.core.StringRedisTemplate;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PayOsAndCryptoUnitTest {

    @Test
    void payOsHmacSignatureVerifiesCanonicalSortedData() {
        AppProperties props = new AppProperties();
        props.getPayment().setPayosChecksumKey("secret_checksum_key_for_unit_test_123456");
        PayOsPaymentGateway gateway = new PayOsPaymentGateway(props);

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("orderCode", 123456789L);
        data.put("amount", 150000);
        data.put("description", "KEO K7M2QX9A A");
        data.put("reference", "FT26344001");

        String sig = gateway.signData(data);
        assertThat(sig).hasSize(64);
        assertThat(gateway.verifyWebhookSignature(data, sig)).isTrue();
        assertThat(gateway.verifyWebhookSignature(data, sig + "0")).isFalse();

        Map<String, Object> tampered = new LinkedHashMap<>(data);
        tampered.put("amount", 140000);
        assertThat(gateway.verifyWebhookSignature(tampered, sig)).isFalse();
    }

    @Test
    void aes256GcmEncryptsWithRandomIvAndDecryptsCleanly() {
        AppProperties props = new AppProperties();
        props.getSecurity().setTokenEncKey("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
        TokenCryptoService crypto = new TokenCryptoService(props);

        String plain = "ya29.a0AfH6SM_sample_oauth_token";
        String enc1 = crypto.encrypt(plain);
        String enc2 = crypto.encrypt(plain);

        assertThat(enc1).isNotEqualTo(plain);
        assertThat(enc1).isNotEqualTo(enc2); // Unique random 12-byte GCM IV each time
        assertThat(crypto.decrypt(enc1)).isEqualTo(plain);
        assertThat(crypto.decrypt(enc2)).isEqualTo(plain);
    }

    @Test
    void bruteForceGuardBlocksAfter5FailedAttemptsAndResetsOnSuccess() {
        AppProperties props = new AppProperties();
        StringRedisTemplate brokenRedis = Mockito.mock(StringRedisTemplate.class);
        Mockito.when(brokenRedis.opsForValue()).thenThrow(new RuntimeException("Redis offline"));
        LoginAttemptService svc = new LoginAttemptService(brokenRedis, props);

        for (int i = 0; i < 5; i++) {
            svc.checkNotBlocked("user@velopitch.vn", "1.2.3.4");
            svc.recordFailure("user@velopitch.vn", "1.2.3.4");
        }
        assertThatThrownBy(() -> svc.checkNotBlocked("user@velopitch.vn", "1.2.3.4"))
                .isInstanceOf(BusinessException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.RATE_LIMITED);

        svc.recordSuccess("user@velopitch.vn", "1.2.3.4");
        svc.checkNotBlocked("user@velopitch.vn", "1.2.3.4");
    }
}
