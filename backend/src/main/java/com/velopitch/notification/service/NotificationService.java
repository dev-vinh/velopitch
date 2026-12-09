package com.velopitch.notification.service;

import com.velopitch.notification.domain.Notification;
import com.velopitch.notification.repo.NotificationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;

    @Transactional
    public void send(UUID userId, String type, String title, String body, String link) {
        Optional.ofNullable(userId).ifPresent(uid -> notificationRepository.save(
                Notification.builder()
                        .id(UUID.randomUUID())
                        .userId(uid)
                        .type(type)
                        .title(title)
                        .body(body)
                        .link(link)
                        .createdAt(Instant.now())
                        .build()
        ));
    }

    @Transactional(readOnly = true)
    public List<Notification> listForUser(UUID userId) {
        return notificationRepository.findTop50ByUserIdOrderByCreatedAtDesc(userId);
    }

    @Transactional
    public void markAllRead(UUID userId) {
        notificationRepository.markAllRead(userId, Instant.now());
    }
}
