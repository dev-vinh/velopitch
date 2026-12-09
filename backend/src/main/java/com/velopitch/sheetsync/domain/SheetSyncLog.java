package com.velopitch.sheetsync.domain;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "sheet_sync_logs")
public class SheetSyncLog {

    @Id
    private UUID id;

    @Column(name = "connection_id", nullable = false)
    private UUID connectionId;

    @Column(nullable = false, length = 10)
    private String direction; // PULL or PUSH

    @Builder.Default
    @Column(name = "rows_ok", nullable = false)
    private int rowsOk = 0;

    @Builder.Default
    @Column(name = "rows_error", nullable = false)
    private int rowsError = 0;

    @Builder.Default
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false, columnDefinition = "jsonb")
    private Map<String, Object> detail = new HashMap<>();

    @Column(nullable = false)
    private Instant at;

    @PrePersist
    protected void onCreate() {
        if (this.at == null) this.at = Instant.now();
    }
}
