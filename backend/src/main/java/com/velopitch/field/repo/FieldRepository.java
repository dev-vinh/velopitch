package com.velopitch.field.repo;

import com.velopitch.field.domain.Field;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface FieldRepository extends JpaRepository<Field, UUID> {
    Page<Field> findByActiveTrue(Pageable pageable);
    Page<Field> findByActiveTrueAndDistrictIgnoreCase(String district, Pageable pageable);
    List<Field> findByActiveTrueOrderByCreatedAtDesc();
    List<Field> findByOwnerUserIdOrderByCreatedAtDesc(UUID ownerUserId);
}
