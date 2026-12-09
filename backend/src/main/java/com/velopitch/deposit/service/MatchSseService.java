package com.velopitch.deposit.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Realtime SSE broadcaster pushing deposit & match confirmation state updates to connected clients.
 */
@Slf4j
@Service
public class MatchSseService {

    private final ConcurrentHashMap<String, CopyOnWriteArrayList<SseEmitter>> emittersByCode = new ConcurrentHashMap<>();

    public SseEmitter subscribe(String matchCode) {
        String key = matchCode.toUpperCase();
        SseEmitter emitter = new SseEmitter(16 * 60 * 1000L); // 16 min (covers 15-min deposit window)
        emittersByCode.computeIfAbsent(key, k -> new CopyOnWriteArrayList<>()).add(emitter);

        Runnable cleanup = () -> removeEmitter(key, emitter);
        emitter.onCompletion(cleanup);
        emitter.onTimeout(cleanup);
        emitter.onError(ex -> cleanup.run());

        try {
            emitter.send(SseEmitter.event().name("connected").data(Map.of("matchCode", key)));
        } catch (IOException ex) {
            cleanup.run();
        }
        return emitter;
    }

    public void publish(String matchCode, String eventName, Map<String, Object> payload) {
        String key = matchCode.toUpperCase();
        List<SseEmitter> list = emittersByCode.get(key);
        if (list == null || list.isEmpty()) return;

        for (SseEmitter emitter : list) {
            try {
                emitter.send(SseEmitter.event().name(eventName).data(payload));
            } catch (Exception ex) {
                log.debug("Removing dead SSE emitter for match {}: {}", key, ex.getMessage());
                removeEmitter(key, emitter);
            }
        }
    }

    private void removeEmitter(String key, SseEmitter emitter) {
        CopyOnWriteArrayList<SseEmitter> list = emittersByCode.get(key);
        if (list != null) {
            list.remove(emitter);
            if (list.isEmpty()) {
                emittersByCode.remove(key, list);
            }
        }
    }
}
