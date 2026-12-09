package com.velopitch.points.domain;

import com.velopitch.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "point_packages")
public class PointPackage extends BaseEntity {

    @Id
    private UUID id;

    @Column(nullable = false, length = 120)
    private String name;

    @Column(nullable = false)
    private int points;

    @Column(nullable = false)
    private long price;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;
}
