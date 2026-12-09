package com.velopitch.sheetsync.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.velopitch.common.config.AppProperties;
import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.field.domain.Field;
import com.velopitch.field.domain.Pitch;
import com.velopitch.field.repo.FieldRepository;
import com.velopitch.field.repo.PitchRepository;
import com.velopitch.field.service.FieldService;
import com.velopitch.identity.service.AuthService;
import com.velopitch.sheetsync.domain.SheetConnection;
import com.velopitch.sheetsync.domain.SheetSyncLog;
import com.velopitch.sheetsync.repo.SheetConnectionRepository;
import com.velopitch.sheetsync.repo.SheetSyncLogRepository;
import com.velopitch.sheetsync.web.SheetSyncDtos;
import com.velopitch.slot.domain.Slot;
import com.velopitch.slot.domain.SlotSource;
import com.velopitch.slot.domain.SlotStatus;
import com.velopitch.slot.repo.SlotRepository;
import com.velopitch.slot.service.SlotService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.web.reactive.function.client.WebClient;
import org.springframework.web.util.UriComponentsBuilder;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class SheetSyncService {

    public static final List<String> EXPECTED_HEADERS = List.of(
            "Ngay", "GioBatDau", "GioKetThuc", "TenSanCon", "LoaiSan",
            "GiaSan", "TrangThai", "MaKeoVeloPitch", "TenDoiA", "GhiChu"
    );

    private static final Pattern SPREADSHEET_ID_PATTERN = Pattern.compile("/spreadsheets/d/([a-zA-Z0-9-_]+)");
    private static final DateTimeFormatter DATE_VN = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME_24 = DateTimeFormatter.ofPattern("HH:mm");

    private final SheetConnectionRepository connectionRepository;
    private final SheetSyncLogRepository syncLogRepository;
    private final FieldRepository fieldRepository;
    private final PitchRepository pitchRepository;
    private final SlotRepository slotRepository;
    private final FieldService fieldService;
    private final TokenCryptoService cryptoService;
    private final AppProperties appProperties;
    private final WebClient webClient = WebClient.builder().build();

    public SheetSyncDtos.OAuthUrlResponse buildOAuthUrl(UUID ownerUserId, UUID fieldId) {
        fieldService.ensureOwnerApproved(ownerUserId);
        String statePayload = ownerUserId + ":" + (fieldId != null ? fieldId : "");
        String encryptedState = cryptoService.encrypt(statePayload);
        String url = UriComponentsBuilder.fromUriString("https://accounts.google.com/o/oauth2/v2/auth")
                .queryParam("client_id", appProperties.getGoogle().getClientId())
                .queryParam("redirect_uri", appProperties.getGoogle().getRedirectUri())
                .queryParam("response_type", "code")
                .queryParam("scope", "https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/userinfo.email")
                .queryParam("access_type", "offline")
                .queryParam("prompt", "consent")
                .queryParam("state", encryptedState)
                .toUriString();
        return new SheetSyncDtos.OAuthUrlResponse(url);
    }

    @Transactional
    public SheetSyncDtos.SheetConnectionDto handleOAuthCallback(String code, String state) {
        String decrypted = cryptoService.decrypt(state);
        String[] parts = decrypted.split(":", -1);
        UUID ownerUserId = UUID.fromString(parts[0]);
        UUID fieldId = parts.length > 1 && !parts[1].isBlank()
                ? UUID.fromString(parts[1])
                : fieldRepository.findByOwnerUserIdOrderByCreatedAtDesc(ownerUserId).stream()
                .findFirst().map(Field::getId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Chủ sân chưa khai báo cụm sân."));

        String accessToken = "dev-google-access-" + UUID.randomUUID();
        String refreshToken = "dev-google-refresh-" + UUID.randomUUID();
        String googleEmail = "owner@gmail.com";
        Instant expiresAt = Instant.now().plusSeconds(3600);

        if (appProperties.getGoogle().getClientId() != null && !appProperties.getGoogle().getClientId().isBlank()) {
            MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
            form.add("code", code);
            form.add("client_id", appProperties.getGoogle().getClientId());
            form.add("client_secret", appProperties.getGoogle().getClientSecret());
            form.add("redirect_uri", appProperties.getGoogle().getRedirectUri());
            form.add("grant_type", "authorization_code");

            JsonNode tokenJson = webClient.post()
                    .uri("https://oauth2.googleapis.com/token")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(BodyInserters.fromFormData(form))
                    .retrieve()
                    .bodyToMono(JsonNode.class)
                    .block();
            if (tokenJson != null && tokenJson.has("access_token")) {
                accessToken = tokenJson.get("access_token").asText();
                if (tokenJson.has("refresh_token")) {
                    refreshToken = tokenJson.get("refresh_token").asText();
                }
                expiresAt = Instant.now().plusSeconds(tokenJson.path("expires_in").asLong(3600));
            }
        }

        SheetConnection conn = connectionRepository.findByFieldId(fieldId).orElseGet(() -> {
            SheetConnection c = new SheetConnection();
            c.setId(UUID.randomUUID());
            c.setOwnerUserId(ownerUserId);
            c.setFieldId(fieldId);
            c.setSpreadsheetId("PENDING_SHEET_ID");
            c.setTabName("LichSan");
            return c;
        });
        conn.setAccessTokenEnc(cryptoService.encrypt(accessToken));
        conn.setRefreshTokenEnc(cryptoService.encrypt(refreshToken));
        conn.setTokenExpiresAt(expiresAt);
        conn.setGoogleEmail(googleEmail);
        conn.setStatus("ACTIVE");
        conn.setLastError(null);
        connectionRepository.save(conn);

        return toDto(conn);
    }

    @Transactional(readOnly = true)
    public SheetSyncDtos.SheetConnectionDto getConnection(UUID ownerUserId) {
        SheetConnection conn = connectionRepository.findFirstByOwnerUserIdOrderByCreatedAtDesc(ownerUserId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Chưa cấu hình kết nối Google Sheet."));
        return toDto(conn);
    }

    @Transactional
    public SheetSyncDtos.SheetConnectionDto saveConnection(UUID ownerUserId, SheetSyncDtos.UpdateSheetRequest req) {
        fieldService.ensureOwnerApproved(ownerUserId);
        UUID fieldId = req.fieldId() != null
                ? req.fieldId()
                : fieldRepository.findByOwnerUserIdOrderByCreatedAtDesc(ownerUserId).stream()
                .findFirst().map(Field::getId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Chưa có cụm sân."));

        String spreadsheetId = extractSpreadsheetId(req.spreadsheetUrl());
        SheetConnection conn = connectionRepository.findByFieldId(fieldId).orElseGet(() -> {
            SheetConnection c = new SheetConnection();
            c.setId(UUID.randomUUID());
            c.setOwnerUserId(ownerUserId);
            c.setFieldId(fieldId);
            c.setAccessTokenEnc(cryptoService.encrypt("pending-oauth-access"));
            c.setRefreshTokenEnc(cryptoService.encrypt("pending-oauth-refresh"));
            return c;
        });
        if (!conn.getOwnerUserId().equals(ownerUserId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        conn.setSpreadsheetId(spreadsheetId);
        conn.setTabName(req.tabName().trim());
        conn.setStatus("ACTIVE");
        conn.setLastError(null);
        connectionRepository.save(conn);
        return toDto(conn);
    }

    @Transactional
    public SheetSyncDtos.SheetConnectionDto pullNow(UUID ownerUserId) {
        SheetConnection conn = connectionRepository.findFirstByOwnerUserIdOrderByCreatedAtDesc(ownerUserId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Chưa kết nối Google Sheet."));
        List<List<String>> rows = fetchRowsFromGoogleSheets(conn);
        processSheetRows(conn, rows);
        return toDto(conn);
    }

    @Transactional
    public SheetSyncDtos.SheetConnectionDto importRowsDirectly(UUID ownerUserId, List<List<String>> rows) {
        SheetConnection conn = connectionRepository.findFirstByOwnerUserIdOrderByCreatedAtDesc(ownerUserId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Chưa kết nối Google Sheet."));
        processSheetRows(conn, rows);
        return toDto(conn);
    }

    @Transactional
    public void pullConnectionScheduled(SheetConnection conn) {
        try {
            List<List<String>> rows = fetchRowsFromGoogleSheets(conn);
            if (!rows.isEmpty()) {
                processSheetRows(conn, rows);
            }
        } catch (Exception ex) {
            log.warn("Sheet pull failed for connection {}: {}", conn.getId(), ex.getMessage());
            conn.setStatus("ERROR");
            conn.setLastError(ex.getMessage());
            connectionRepository.save(conn);
        }
    }

    /**
     * Core 1-way Google Sheet processor:
     * 1. Validates 10-column template header row.
     * 2. Hashes columns A–F (Ngay|GioBatDau|GioKetThuc|TenSanCon|LoaiSan|GiaSan) to skip unchanged rows.
     * 3. Validates date/time/pitch/price/status per row and logs exact 1-based row errors.
     * 4. Upserts OPEN/CLOSED slots without disturbing HELD or CONFIRMED matches.
     */
    @Transactional
    public SheetSyncLog processSheetRows(SheetConnection conn, List<List<String>> rows) {
        List<SheetSyncDtos.RowErrorDto> errors = new ArrayList<>();
        int rowsOk = 0;

        if (rows == null || rows.isEmpty()) {
            errors.add(new SheetSyncDtos.RowErrorDto(1, "Header", "Trang tính trống, thiếu dòng tiêu đề 10 cột mẫu."));
        } else {
            // Validate 10-column header template on Row 1
            List<String> header = rows.get(0);
            if (header.size() < 10) {
                errors.add(new SheetSyncDtos.RowErrorDto(
                        1, "Header", "Template không đúng chuẩn 10 cột (hiện có " + header.size() + " cột)."));
            } else {
                for (int c = 0; c < 10; c++) {
                    String actual = header.get(c) == null ? "" : header.get(c).trim();
                    String expected = EXPECTED_HEADERS.get(c);
                    if (!actual.equalsIgnoreCase(expected)) {
                        errors.add(new SheetSyncDtos.RowErrorDto(
                                1, expected, "Cột " + (c + 1) + " phải là \"" + expected + "\" (nhận được \"" + actual + "\")."));
                    }
                }
            }

            if (errors.isEmpty()) {
                Map<String, Pitch> pitchByNameLower = pitchRepository.findByFieldIdOrderByNameAsc(conn.getFieldId())
                        .stream()
                        .collect(Collectors.toMap(p -> p.getName().trim().toLowerCase(), p -> p, (a, b) -> a));

                for (int i = 1; i < rows.size(); i++) {
                    int rowNumber = i + 1; // 1-based spreadsheet row number
                    List<String> row = rows.get(i);
                    if (row == null || row.stream().allMatch(cell -> cell == null || cell.isBlank())) {
                        continue;
                    }

                    String colDate = cell(row, 0);
                    String colStart = cell(row, 1);
                    String colEnd = cell(row, 2);
                    String colPitch = cell(row, 3);
                    String colType = cell(row, 4);
                    String colPrice = cell(row, 5);
                    String colStatus = cell(row, 6);

                    // Compute SHA-256 hash of columns A–F (index 0..5)
                    String afConcat = String.join("|", colDate, colStart, colEnd, colPitch, colType, colPrice);
                    String rowHash = AuthService.sha256Hex(afConcat);
                    String sheetRowRef = conn.getTabName() + "!A" + rowNumber;

                    // Validate date (dd/MM/yyyy)
                    LocalDate date;
                    try {
                        date = LocalDate.parse(colDate, DATE_VN);
                    } catch (DateTimeParseException ex) {
                        errors.add(new SheetSyncDtos.RowErrorDto(rowNumber, "Ngay",
                                "Ngày \"" + colDate + "\" không đúng định dạng dd/MM/yyyy."));
                        continue;
                    }

                    // Validate start/end time (HH:mm)
                    LocalTime startTime;
                    LocalTime endTime;
                    try {
                        startTime = LocalTime.parse(colStart, TIME_24);
                    } catch (DateTimeParseException ex) {
                        errors.add(new SheetSyncDtos.RowErrorDto(rowNumber, "GioBatDau",
                                "Giờ bắt đầu \"" + colStart + "\" không đúng định dạng HH:mm."));
                        continue;
                    }
                    try {
                        endTime = LocalTime.parse(colEnd, TIME_24);
                    } catch (DateTimeParseException ex) {
                        errors.add(new SheetSyncDtos.RowErrorDto(rowNumber, "GioKetThuc",
                                "Giờ kết thúc \"" + colEnd + "\" không đúng định dạng HH:mm."));
                        continue;
                    }
                    if (!endTime.isAfter(startTime)) {
                        errors.add(new SheetSyncDtos.RowErrorDto(rowNumber, "GioKetThuc",
                                "Giờ kết thúc phải sau giờ bắt đầu (" + colStart + " – " + colEnd + ")."));
                        continue;
                    }

                    // Validate pitch exists in this field
                    Pitch pitch = pitchByNameLower.get(colPitch.toLowerCase());
                    if (pitch == null) {
                        errors.add(new SheetSyncDtos.RowErrorDto(rowNumber, "TenSanCon",
                                "Tên sân con \"" + colPitch + "\" chưa được khai báo trong cụm sân."));
                        continue;
                    }

                    // Validate price > 0
                    long price;
                    try {
                        String digitsOnly = colPrice.replace(".", "").replace(",", "").replace("đ", "").trim();
                        price = Long.parseLong(digitsOnly);
                        if (price <= 0) throw new NumberFormatException("<=0");
                    } catch (NumberFormatException ex) {
                        errors.add(new SheetSyncDtos.RowErrorDto(rowNumber, "GiaSan",
                                "Giá sân \"" + colPrice + "\" không hợp lệ (phải > 0)."));
                        continue;
                    }

                    SlotStatus targetStatus = parseSheetStatus(colStatus);
                    Instant startAt = date.atTime(startTime).atZone(SlotService.VN_ZONE).toInstant();
                    Instant endAt = date.atTime(endTime).atZone(SlotService.VN_ZONE).toInstant();

                    // Check existing slot by pitch+time or rowRef
                    Optional<Slot> existingOpt = slotRepository.findByPitchIdAndStartAtAndEndAt(
                            pitch.getId(), startAt, endAt);
                    if (existingOpt.isPresent()) {
                        Slot existing = existingOpt.get();
                        // Skip unchanged A–F hash when status also matches
                        if (rowHash.equals(existing.getRowHash()) && existing.getStatus() == targetStatus) {
                            rowsOk++;
                            continue;
                        }
                        // Never overwrite HELD or CONFIRMED slots from sheet pull!
                        if (existing.getStatus() == SlotStatus.HELD || existing.getStatus() == SlotStatus.CONFIRMED) {
                            rowsOk++;
                            continue;
                        }
                        existing.setPrice(price);
                        existing.setStatus(targetStatus);
                        existing.setRowHash(rowHash);
                        existing.setSheetRowRef(sheetRowRef);
                        existing.setSource(SlotSource.SHEET);
                        slotRepository.save(existing);
                        rowsOk++;
                    } else {
                        Slot slot = new Slot();
                        slot.setId(UUID.randomUUID());
                        slot.setPitchId(pitch.getId());
                        slot.setStartAt(startAt);
                        slot.setEndAt(endAt);
                        slot.setPrice(price);
                        slot.setStatus(targetStatus);
                        slot.setSource(SlotSource.SHEET);
                        slot.setSheetRowRef(sheetRowRef);
                        slot.setRowHash(rowHash);
                        try {
                            slotRepository.saveAndFlush(slot);
                            rowsOk++;
                        } catch (DataIntegrityViolationException ex) {
                            errors.add(new SheetSyncDtos.RowErrorDto(rowNumber, "GioBatDau",
                                    "Khung giờ bị chồng lấp với slot đã tồn tại trên " + pitch.getName() + "."));
                        }
                    }
                }
            }
        }

        SheetSyncLog syncLog = new SheetSyncLog();
        syncLog.setId(UUID.randomUUID());
        syncLog.setConnectionId(conn.getId());
        syncLog.setDirection("PULL");
        syncLog.setRowsOk(rowsOk);
        syncLog.setRowsError(errors.size());
        Map<String, Object> detail = new HashMap<>();
        detail.put("errors", errors.stream().map(e -> Map.of(
                "rowNumber", e.rowNumber(),
                "column", e.column() != null ? e.column() : "",
                "message", e.message()
        )).toList());
        syncLog.setDetail(detail);
        syncLog.setAt(Instant.now());
        syncLogRepository.save(syncLog);

        conn.setLastPullAt(syncLog.getAt());
        conn.setLastError(errors.isEmpty() ? null : errors.get(0).message());
        connectionRepository.save(conn);
        return syncLog;
    }

    private List<List<String>> fetchRowsFromGoogleSheets(SheetConnection conn) {
        if (conn.getSpreadsheetId() == null || conn.getSpreadsheetId().equals("PENDING_SHEET_ID")
                || appProperties.getGoogle().getClientId() == null || appProperties.getGoogle().getClientId().isBlank()) {
            // Return valid header-only sheet when running locally without live Google credentials
            return List.of(EXPECTED_HEADERS);
        }
        String accessToken = cryptoService.decrypt(conn.getAccessTokenEnc());
        String range = conn.getTabName() + "!A1:J1000";
        JsonNode json = webClient.get()
                .uri("https://sheets.googleapis.com/v4/spreadsheets/{id}/values/{range}",
                        conn.getSpreadsheetId(), range)
                .headers(h -> h.setBearerAuth(accessToken))
                .retrieve()
                .bodyToMono(JsonNode.class)
                .block();
        if (json == null || !json.has("values")) {
            return List.of();
        }
        List<List<String>> out = new ArrayList<>();
        for (JsonNode rowNode : json.get("values")) {
            List<String> row = new ArrayList<>();
            for (JsonNode cellNode : rowNode) {
                row.add(cellNode.asText(""));
            }
            out.add(row);
        }
        return out;
    }

    private SlotStatus parseSheetStatus(String raw) {
        String normalized = raw == null ? "" : raw.trim().toUpperCase();
        if (normalized.equals("DONG") || normalized.equals("ĐÓNG") || normalized.equals("CLOSED")) {
            return SlotStatus.CLOSED;
        }
        return SlotStatus.OPEN;
    }

    private String cell(List<String> row, int index) {
        if (index >= row.size() || row.get(index) == null) return "";
        return row.get(index).trim();
    }

    private String extractSpreadsheetId(String urlOrId) {
        Matcher m = SPREADSHEET_ID_PATTERN.matcher(urlOrId.trim());
        if (m.find()) {
            return m.group(1);
        }
        return urlOrId.trim();
    }

    @SuppressWarnings("unchecked")
    private SheetSyncDtos.SheetConnectionDto toDto(SheetConnection conn) {
        Field field = fieldRepository.findById(conn.getFieldId()).orElse(null);
        List<SheetSyncDtos.SyncLogDto> logs = syncLogRepository.findTop20ByConnectionIdOrderByAtDesc(conn.getId())
                .stream()
                .map(l -> {
                    List<SheetSyncDtos.RowErrorDto> rowErrors = new ArrayList<>();
                    Object rawErrors = l.getDetail() != null ? l.getDetail().get("errors") : null;
                    if (rawErrors instanceof List<?> list) {
                        for (Object item : list) {
                            if (item instanceof Map<?, ?> map) {
                                int rn = map.get("rowNumber") instanceof Number n ? n.intValue() : 0;
                                String col = map.get("column") != null ? map.get("column").toString() : "";
                                String msg = map.get("message") != null ? map.get("message").toString() : "";
                                rowErrors.add(new SheetSyncDtos.RowErrorDto(rn, col, msg));
                            }
                        }
                    }
                    return new SheetSyncDtos.SyncLogDto(
                            l.getId(), l.getDirection(), l.getRowsOk(), l.getRowsError(), rowErrors, l.getAt());
                })
                .toList();

        return new SheetSyncDtos.SheetConnectionDto(
                conn.getId(),
                conn.getFieldId(),
                field != null ? field.getName() : "",
                "https://docs.google.com/spreadsheets/d/" + conn.getSpreadsheetId() + "/edit",
                conn.getSpreadsheetId(),
                conn.getTabName(),
                List.of(conn.getTabName()),
                conn.getGoogleEmail(),
                conn.getStatus(),
                conn.getLastPullAt(),
                conn.getLastError(),
                logs
        );
    }
}
