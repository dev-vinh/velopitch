package com.velopitch.common.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Getter
@Setter
@Configuration
@ConfigurationProperties(prefix = "app")
public class AppProperties {
    private String baseUrl = "http://localhost:5173";
    private SecurityProps security = new SecurityProps();
    private PaymentProps payment = new PaymentProps();
    private GoogleProps google = new GoogleProps();

    @Getter
    @Setter
    public static class SecurityProps {
        private String tokenEncKey = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
        private int loginMaxAttempts = 5;
        private int loginLockMinutes = 15;
    }

    @Getter
    @Setter
    public static class PaymentProps {
        private String provider = "payos";
        private String payosClientId = "";
        private String payosApiKey = "";
        private String payosChecksumKey = "dev_payos_checksum_key_32_chars_minimum";
        private String payosBaseUrl = "https://api-merchant.payos.vn";
    }

    @Getter
    @Setter
    public static class GoogleProps {
        private String clientId = "";
        private String clientSecret = "";
        private String redirectUri = "http://localhost:8080/api/v1/owner/sheet/callback";
    }
}
