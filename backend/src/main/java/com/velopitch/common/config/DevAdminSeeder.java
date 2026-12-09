package com.velopitch.common.config;

import com.velopitch.identity.domain.User;
import com.velopitch.identity.domain.UserRole;
import com.velopitch.identity.domain.UserStatus;
import com.velopitch.identity.repo.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Slf4j
@Component
@Profile("dev")
@RequiredArgsConstructor
public class DevAdminSeeder implements ApplicationRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    public void run(ApplicationArguments args) {
        String email = "admin@velopitch.vn";
        if (userRepository.existsByEmailIgnoreCase(email)) {
            return;
        }
        User admin = User.builder()
                .id(UUID.randomUUID())
                .email(email)
                .passwordHash(passwordEncoder.encode("Admin@123456"))
                .fullName("Quản trị viên VeloPitch")
                .phone("0900000000")
                .role(UserRole.ADMIN)
                .status(UserStatus.ACTIVE)
                .build();
        userRepository.save(admin);
        log.info("Seeded dev admin account: {}", email);
    }
}
