package com.velopitch.sheetsync.domain;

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
@Table(name = "sheet_connections")
public class SheetConnection extends BaseEntity {

    @Id
    private UUID id;

    @Column(name = "owner_user_id", nullable = false)
    private UUID ownerUserId;

    @Column(name = "field_id", nullable = false)
    private UUID fieldId;

    @Column(name = "spreadsheet_id", nullable = false, length = 128)
    private String spreadsheetId;

    @Column(name = "tab_name", nullable = false, length = 128)
    private String tabName;

    @Column(name = "google_email", length = 255)
    private String googleEmail;

    @Column(name = "access_token_enc", nullable = false)
    private String accessTokenEnc;

    @Column(name = "refresh_token_enc", nullable = false)
    private String refreshTokenEnc;

    @Column(name = "token_expires_at")
    private Instant tokenExpiresAt;

    @Builder.Default
    @Column(nullable = false, length = 20)
    private String status = "ACTIVE";

    @Column(name = "last_pull_at")
    private Instant lastPullAt;

    @Column(name = "last_error")
    private String lastError;
}
