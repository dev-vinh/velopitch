package com.velopitch.field.repo;

import com.velopitch.field.domain.Pitch;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PitchRepository extends JpaRepository<Pitch, UUID> {
    List<Pitch> findByFieldIdAndActiveTrue(UUID fieldId);
    List<Pitch> findByFieldIdOrderByNameAsc(UUID fieldId);
    Optional<Pitch> findByFieldIdAndNameIgnoreCase(UUID fieldId, String name);
    boolean existsByFieldIdAndNameIgnoreCase(UUID fieldId, String name);
}
