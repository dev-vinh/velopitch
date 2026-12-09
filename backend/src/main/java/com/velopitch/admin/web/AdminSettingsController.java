package com.velopitch.admin.web;

import com.velopitch.common.entity.SystemSetting;
import com.velopitch.common.repo.SystemSettingRepository;
import com.velopitch.common.service.AuditLogService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/settings")
@RequiredArgsConstructor
public class AdminSettingsController {

    private final SystemSettingRepository settingRepository;
    private final AuditLogService auditLogService;

    @GetMapping
    public Map<String, String> getAllSettings() {
        Map<String, String> map = new LinkedHashMap<>();
        settingRepository.findAll().forEach(s -> map.put(s.getKey(), s.getValue()));
        return map;
    }

    @PutMapping
    @Transactional
    public Map<String, String> updateSettings(@RequestBody Map<String, String> updates,
                                              Authentication auth,
                                              HttpServletRequest httpReq) {
        UUID adminId = UUID.fromString(auth.getName());
        Map<String, Object> before = new LinkedHashMap<>();
        Map<String, Object> after = new LinkedHashMap<>();
        Instant now = Instant.now();

        for (Map.Entry<String, String> entry : updates.entrySet()) {
            String key = entry.getKey();
            String val = entry.getValue();
            if (key == null || key.isBlank() || val == null) continue;

            SystemSetting setting = settingRepository.findById(key).orElseGet(() -> {
                SystemSetting s = new SystemSetting();
                s.setKey(key);
                return s;
            });
            before.put(key, setting.getValue());
            setting.setValue(val.trim());
            setting.setUpdatedBy(adminId);
            setting.setUpdatedAt(now);
            settingRepository.save(setting);
            after.put(key, setting.getValue());
        }

        auditLogService.record(adminId, "UPDATE_SYSTEM_SETTINGS", "SYSTEM_SETTING", "BATCH",
                before, after, httpReq.getRemoteAddr());

        return getAllSettings();
    }
}
