package com.velopitch.slot.domain;

import com.velopitch.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "slots")
public class Slot extends BaseEntity {

    @Id
    private UUID id;

    @Column(name = "pitch_id", nullable = false)
    private UUID pitchId;

    @Column(name = "start_at", nullable = false)
    private Instant startAt;

    @Column(name = "end_at", nullable = false)
    private Instant endAt;

    @Column(nullable = false)
    private long price;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private SlotStatus status = SlotStatus.OPEN;

    @Column(name = "match_id")
    private UUID matchId;

    @Column(name = "sheet_row_ref", length = 64)
    private String sheetRowRef;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private SlotSource source = SlotSource.MANUAL;

    @Column(name = "row_hash", length = 64)
    private String rowHash;

    @Version
    private long version;
}
