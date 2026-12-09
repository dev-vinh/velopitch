package com.velopitch.field.domain;

import com.velopitch.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

@Getter
@Setter
@Entity
@Table(name = "pitches")
public class Pitch extends BaseEntity {

    @Id
    private UUID id;

    @Column(name = "field_id", nullable = false)
    private UUID fieldId;

    @Column(nullable = false, length = 100)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "pitch_type", nullable = false, length = 20)
    private PitchType pitchType;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;
}
