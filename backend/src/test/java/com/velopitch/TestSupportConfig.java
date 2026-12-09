package com.velopitch;

import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.core.SimpleLock;
import org.mockito.Mockito;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.StringRedisTemplate;

import java.util.Optional;

@TestConfiguration
public class TestSupportConfig {

    @Bean
    @Primary
    public LockProvider testLockProvider() {
        return lockConfiguration -> Optional.of((SimpleLock) () -> {});
    }

    @Bean
    @Primary
    public RedisConnectionFactory testRedisConnectionFactory() {
        return Mockito.mock(RedisConnectionFactory.class);
    }

    @Bean
    @Primary
    public StringRedisTemplate testStringRedisTemplate() {
        return Mockito.mock(StringRedisTemplate.class);
    }
}
