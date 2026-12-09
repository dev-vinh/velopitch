package com.velopitch.sheetsync.web;

import jakarta.validation.constraints.NotBlank;

import lombok.Builder;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public final class SheetSyncDtos {

    @Builder
    public record RowErrorDto(
            int rowNumber,
            String column,
            String message
    ) {}

    @Builder
    public record SyncLogDto(
            UUID id,
            String direction,
            int rowsOk,
            int rowsError,
            List<RowErrorDto> errors,
            Instant at
    ) {}

    @Builder
    public record SheetConnectionDto(
            UUID id,
            UUID fieldId,
            String fieldName,
            String spreadsheetUrl,
            String spreadsheetId,
            String tabName,
            List<String> availableTabs,
            String googleEmail,
            String status,
            Instant lastPullAt,
            String lastError,
            List<SyncLogDto> logs
    ) {}

    public record UpdateSheetRequest(
            UUID fieldId,
            @NotBlank String spreadsheetUrl,
            @NotBlank String tabName
    ) {}

    public record OAuthUrlResponse(
            String url
    ) {}

    /** Direct 10-column matrix payload for testing & local sync verification without live Google API */
    public record ImportRowsRequest(
            List<List<String>> rows
    ) {}
}
