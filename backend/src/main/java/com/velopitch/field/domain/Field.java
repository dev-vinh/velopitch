package com.velopitch.field.domain;

import com.velopitch.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "fields")
public class Field extends BaseEntity {

    @Id
    private UUID id;

    @Column(name = "owner_user_id", nullable = false)
    private UUID ownerUserId;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(nullable = false)
    private String address;

    @Column(nullable = false, length = 80)
    private String district;

    private Double lat;
    private Double lng;
    private String description;

    @Column(name = "phone_public", length = 30)
    private String phonePublic;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;
}
