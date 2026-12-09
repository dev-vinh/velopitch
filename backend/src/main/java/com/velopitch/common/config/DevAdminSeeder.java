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
        User admin = new User();
        admin.setId(UUID.randomUUID());
        admin.setEmail(email);
        admin.setPasswordHash(passwordEncoder.encode("Admin@123456"));
        admin.setFullName("Quản trị viên VeloPitch");
        admin.setPhone("0900000000");
        admin.setRole(UserRole.ADMIN);
        admin.setStatus(UserStatus.ACTIVE);
        userRepository.save(admin);
        log.info("Seeded dev admin account: {}", email);
    }
}
