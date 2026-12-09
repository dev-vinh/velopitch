package com.velopitch.common.service;

import com.velopitch.common.entity.SystemSetting;
import com.velopitch.common.repo.SystemSettingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class SystemSettingService {

    private final SystemSettingRepository repository;

    public int getInt(String key, int defaultValue) {
        return repository.findById(key)
                .map(SystemSetting::getValue)
                .map(Integer::parseInt)
                .orElse(defaultValue);
    }

    public String getString(String key, String defaultValue) {
        return repository.findById(key)
                .map(SystemSetting::getValue)
                .orElse(defaultValue);
    }
}
