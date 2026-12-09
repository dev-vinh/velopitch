package com.velopitch.points.repo;

import com.velopitch.points.domain.PointPackage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PointPackageRepository extends JpaRepository<PointPackage, UUID> {
    List<PointPackage> findByActiveTrueOrderByPointsAsc();
}
