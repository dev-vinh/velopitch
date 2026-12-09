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
        String statePayload = ownerUserId + ":" + Optional.ofNullable(fieldId).map(UUID::toString).orElse("");
        String url = UriComponentsBuilder.fromUriString("https://accounts.google.com/o/oauth2/v2/auth")
                .queryParam("client_id", appProperties.getGoogle().getClientId())
                .queryParam("redirect_uri", appProperties.getGoogle().getRedirectUri())
                .queryParam("response_type", "code")
                .queryParam("scope", "https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/userinfo.email")
                .queryParam("access_type", "offline")
                .queryParam("prompt", "consent")
                .queryParam("state", cryptoService.encrypt(statePayload))
                .toUriString();
        return new SheetSyncDtos.OAuthUrlResponse(url);
    }

    @Transactional
    public SheetSyncDtos.SheetConnectionDto handleOAuthCallback(String code, String state) {
        String[] parts = cryptoService.decrypt(state).split(":", -1);
        UUID ownerUserId = UUID.fromString(parts[0]);
        UUID fieldId = Optional.of(parts)
                .filter(p -> p.length > 1 && !p[1].isBlank())
                .map(p -> UUID.fromString(p[1]))
                .orElseGet(() -> resolveDefaultFieldId(ownerUserId));

        String accessToken = "dev-google-access-" + UUID.randomUUID();
        String refreshToken = "dev-google-refresh-" + UUID.randomUUID();
        Instant expiresAt = Instant.now().plusSeconds(3600);
        String googleEmail = null;

        Optional<String> clientIdOpt = Optional.ofNullable(appProperties.getGoogle().getClientId()).filter(s -> !s.isBlank());
        if (clientIdOpt.isPresent()) {
            MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
            form.add("code", code);
            form.add("client_id", clientIdOpt.get());
            form.add("client_secret", appProperties.getGoogle().getClientSecret());
            form.add("redirect_uri", appProperties.getGoogle().getRedirectUri());
            form.add("grant_type", "authorization_code");

            Optional<JsonNode> tokenOpt = Optional.ofNullable(webClient.post()
                            .uri("https://oauth2.googleapis.com/token")
                            .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                            .body(BodyInserters.fromFormData(form))
                            .retrieve()
                            .bodyToMono(JsonNode.class)
                            .block())
                    .filter(j -> j.has("access_token"));

            if (tokenOpt.isEmpty()) {
                throw new BusinessException(ErrorCode.INTERNAL_ERROR, "Không thể đổi mã xác thực Google OAuth.");
            }
            JsonNode tokenJson = tokenOpt.get();
            accessToken = tokenJson.get("access_token").asText();
            if (tokenJson.has("refresh_token")) {
                refreshToken = tokenJson.get("refresh_token").asText();
            }
            expiresAt = Instant.now().plusSeconds(tokenJson.path("expires_in").asLong(3600));
            googleEmail = fetchGoogleUserEmail(accessToken).orElse(null);
        }

        SheetConnection conn = connectionRepository.findByFieldId(fieldId)
                .orElseGet(() -> SheetConnection.builder()
                        .id(UUID.randomUUID())
                        .ownerUserId(ownerUserId)
                        .fieldId(fieldId)
                        .spreadsheetId("PENDING_SHEET_ID")
                        .tabName("LichSan")
                        .build());

        conn.setAccessTokenEnc(cryptoService.encrypt(accessToken));
        conn.setRefreshTokenEnc(cryptoService.encrypt(refreshToken));
        conn.setTokenExpiresAt(expiresAt);
        if (googleEmail != null) {
            conn.setGoogleEmail(googleEmail);
        }
        conn.setStatus("ACTIVE");
        conn.setLastError(null);
        connectionRepository.save(conn);

        return toDto(conn);
    }

    @Transactional(readOnly = true)
    public SheetSyncDtos.SheetConnectionDto getConnection(UUID ownerUserId) {
        return connectionRepository.findFirstByOwnerUserIdOrderByCreatedAtDesc(ownerUserId)
                .map(this::toDto)
                .orElseGet(() -> {
                    Optional<Field> firstField = fieldRepository.findByOwnerUserIdOrderByCreatedAtDesc(ownerUserId)
                            .stream()
                            .findFirst();
                    return SheetSyncDtos.SheetConnectionDto.builder()
                            .fieldId(firstField.map(Field::getId).orElse(null))
                            .fieldName(firstField.map(Field::getName).orElse(""))
                            .spreadsheetUrl("")
                            .spreadsheetId("")
                            .tabName("LichSan")
                            .availableTabs(List.of("LichSan"))
                            .googleEmail("")
                            .status("DISCONNECTED")
                            .logs(List.of())
                            .build();
                });
    }

    @Transactional
    public SheetSyncDtos.SheetConnectionDto saveConnection(UUID ownerUserId, SheetSyncDtos.UpdateSheetRequest req) {
        fieldService.ensureOwnerApproved(ownerUserId);
        UUID fieldId = Optional.ofNullable(req.fieldId()).orElseGet(() -> resolveDefaultFieldId(ownerUserId));

        SheetConnection conn = connectionRepository.findByFieldId(fieldId)
                .orElseGet(() -> SheetConnection.builder()
                        .id(UUID.randomUUID())
                        .ownerUserId(ownerUserId)
                        .fieldId(fieldId)
                        .accessTokenEnc(cryptoService.encrypt("pending-oauth-access"))
                        .refreshTokenEnc(cryptoService.encrypt("pending-oauth-refresh"))
                        .build());
        if (!conn.getOwnerUserId().equals(ownerUserId)) {
            throw new BusinessException(ErrorCode.FORBIDDEN);
        }
        conn.setSpreadsheetId(extractSpreadsheetId(req.spreadsheetUrl()));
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
        processSheetRows(conn, fetchRowsFromGoogleSheets(conn));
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

    @Transactional
    public SheetSyncLog processSheetRows(SheetConnection conn, List<List<String>> rows) {
        List<SheetSyncDtos.RowErrorDto> errors = new ArrayList<>();
        int rowsOk = 0;

        if (rows == null || rows.isEmpty()) {
            errors.add(rowError(1, "Header", "Trang tính trống, thiếu dòng tiêu đề 10 cột mẫu."));
        } else {
            validateHeader(rows.get(0), errors);

            if (errors.isEmpty()) {
                Map<String, Pitch> pitchByNameLower = pitchRepository.findByFieldIdOrderByNameAsc(conn.getFieldId())
                        .stream()
                        .collect(Collectors.toMap(p -> p.getName().trim().toLowerCase(), p -> p, (a, b) -> a));

                for (int i = 1; i < rows.size(); i++) {
                    int rowNumber = i + 1;
                    List<String> row = rows.get(i);
                    if (row == null || row.stream().allMatch(cell -> cell == null || cell.isBlank())) {
                        continue;
                    }
                    if (processDataRow(conn, rowNumber, row, pitchByNameLower, errors)) {
                        rowsOk++;
                    }
                }
            }
        }

        Map<String, Object> detail = Map.of("errors", errors.stream().map(e -> Map.of(
                "rowNumber", e.rowNumber(),
                "column", Optional.ofNullable(e.column()).orElse(""),
                "message", e.message()
        )).toList());

        SheetSyncLog syncLog = syncLogRepository.save(SheetSyncLog.builder()
                .id(UUID.randomUUID())
                .connectionId(conn.getId())
                .direction("PULL")
                .rowsOk(rowsOk)
                .rowsError(errors.size())
                .detail(detail)
                .at(Instant.now())
                .build());

        conn.setLastPullAt(syncLog.getAt());
        conn.setLastError(errors.stream().findFirst().map(SheetSyncDtos.RowErrorDto::message).orElse(null));
        connectionRepository.save(conn);
        return syncLog;
    }

    private void validateHeader(List<String> header, List<SheetSyncDtos.RowErrorDto> errors) {
        if (header.size() < 10) {
            errors.add(rowError(1, "Header", "Template không đúng chuẩn 10 cột (hiện có " + header.size() + " cột)."));
            return;
        }
        for (int c = 0; c < 10; c++) {
            String actual = Optional.ofNullable(header.get(c)).map(String::trim).orElse("");
            String expected = EXPECTED_HEADERS.get(c);
            if (!actual.equalsIgnoreCase(expected)) {
                errors.add(rowError(1, expected,
                        "Cột " + (c + 1) + " phải là \"" + expected + "\" (nhận được \"" + actual + "\")."));
            }
        }
    }

    private boolean processDataRow(SheetConnection conn,
                                   int rowNumber,
                                   List<String> row,
                                   Map<String, Pitch> pitchByNameLower,
                                   List<SheetSyncDtos.RowErrorDto> errors) {
        String colDate = cell(row, 0);
        String colStart = cell(row, 1);
        String colEnd = cell(row, 2);
        String colPitch = cell(row, 3);
        String colType = cell(row, 4);
        String colPrice = cell(row, 5);
        String colStatus = cell(row, 6);

        String rowHash = AuthService.sha256Hex(String.join("|", colDate, colStart, colEnd, colPitch, colType, colPrice));
        String sheetRowRef = conn.getTabName() + "!A" + rowNumber;

        Optional<LocalDate> dateOpt = parseDate(colDate);
        if (dateOpt.isEmpty()) {
            errors.add(rowError(rowNumber, "Ngay", "Ngày \"" + colDate + "\" không đúng định dạng dd/MM/yyyy."));
            return false;
        }

        Optional<LocalTime> startOpt = parseTime(colStart);
        if (startOpt.isEmpty()) {
            errors.add(rowError(rowNumber, "GioBatDau", "Giờ bắt đầu \"" + colStart + "\" không đúng định dạng HH:mm."));
            return false;
        }

        Optional<LocalTime> endOpt = parseTime(colEnd);
        if (endOpt.isEmpty()) {
            errors.add(rowError(rowNumber, "GioKetThuc", "Giờ kết thúc \"" + colEnd + "\" không đúng định dạng HH:mm."));
            return false;
        }

        if (!endOpt.get().isAfter(startOpt.get())) {
            errors.add(rowError(rowNumber, "GioKetThuc",
                    "Giờ kết thúc phải sau giờ bắt đầu (" + colStart + " – " + colEnd + ")."));
            return false;
        }

        Optional<Pitch> pitchOpt = Optional.ofNullable(pitchByNameLower.get(colPitch.toLowerCase()));
        if (pitchOpt.isEmpty()) {
            errors.add(rowError(rowNumber, "TenSanCon",
                    "Tên sân con \"" + colPitch + "\" chưa được khai báo trong cụm sân."));
            return false;
        }

        Optional<Long> priceOpt = parsePrice(colPrice);
        if (priceOpt.isEmpty()) {
            errors.add(rowError(rowNumber, "GiaSan", "Giá sân \"" + colPrice + "\" không hợp lệ (phải > 0)."));
            return false;
        }

        Pitch pitch = pitchOpt.get();
        long price = priceOpt.get();
        SlotStatus targetStatus = parseSheetStatus(colStatus);
        Instant startAt = dateOpt.get().atTime(startOpt.get()).atZone(SlotService.VN_ZONE).toInstant();
        Instant endAt = dateOpt.get().atTime(endOpt.get()).atZone(SlotService.VN_ZONE).toInstant();

        Optional<Slot> existingOpt = slotRepository.findByPitchIdAndStartAtAndEndAt(pitch.getId(), startAt, endAt);
        if (existingOpt.isPresent()) {
            Slot existing = existingOpt.get();
            boolean unchanged = rowHash.equals(existing.getRowHash()) && existing.getStatus() == targetStatus;
            boolean protectedStatus = existing.getStatus() == SlotStatus.HELD || existing.getStatus() == SlotStatus.CONFIRMED;
            if (!unchanged && !protectedStatus) {
                existing.setPrice(price);
                existing.setStatus(targetStatus);
                existing.setRowHash(rowHash);
                existing.setSheetRowRef(sheetRowRef);
                existing.setSource(SlotSource.SHEET);
                slotRepository.save(existing);
            }
            return true;
        }

        try {
            slotRepository.saveAndFlush(Slot.builder()
                    .id(UUID.randomUUID())
                    .pitchId(pitch.getId())
                    .startAt(startAt)
                    .endAt(endAt)
                    .price(price)
                    .status(targetStatus)
                    .source(SlotSource.SHEET)
                    .sheetRowRef(sheetRowRef)
                    .rowHash(rowHash)
                    .build());
            return true;
        } catch (DataIntegrityViolationException ex) {
            errors.add(rowError(rowNumber, "GioBatDau",
                    "Khung giờ bị chồng lấp với slot đã tồn tại trên " + pitch.getName() + "."));
            return false;
        }
    }

    private UUID resolveDefaultFieldId(UUID ownerUserId) {
        return fieldRepository.findByOwnerUserIdOrderByCreatedAtDesc(ownerUserId).stream()
                .findFirst()
                .map(Field::getId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Chủ sân chưa khai báo cụm sân."));
    }

    private Optional<String> fetchGoogleUserEmail(String accessToken) {
        try {
            return Optional.ofNullable(webClient.get()
                            .uri("https://www.googleapis.com/oauth2/v2/userinfo")
                            .headers(h -> h.setBearerAuth(accessToken))
                            .retrieve()
                            .bodyToMono(JsonNode.class)
                            .block())
                    .filter(j -> j.hasNonNull("email"))
                    .map(j -> j.get("email").asText())
                    .filter(s -> !s.isBlank());
        } catch (Exception ex) {
            log.warn("Could not fetch Google userinfo email: {}", ex.getMessage());
            return Optional.empty();
        }
    }

    private List<List<String>> fetchRowsFromGoogleSheets(SheetConnection conn) {
        boolean oauthConfigured = Optional.ofNullable(appProperties.getGoogle().getClientId())
                .filter(s -> !s.isBlank())
                .isPresent();
        boolean sheetLinked = Optional.ofNullable(conn.getSpreadsheetId())
                .filter(id -> !id.isBlank() && !"PENDING_SHEET_ID".equals(id))
                .isPresent();
        if (!oauthConfigured) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR,
                    "Hệ thống chưa cấu hình Google OAuth (GOOGLE_CLIENT_ID).");
        }
        if (!sheetLinked) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR,
                    "Chưa nhập đường dẫn Google Sheet hợp lệ để đồng bộ.");
        }
        String accessToken = cryptoService.decrypt(conn.getAccessTokenEnc());
        String range = conn.getTabName() + "!A1:J1000";
        return Optional.ofNullable(webClient.get()
                        .uri("https://sheets.googleapis.com/v4/spreadsheets/{id}/values/{range}",
                                conn.getSpreadsheetId(), range)
                        .headers(h -> h.setBearerAuth(accessToken))
                        .retrieve()
                        .bodyToMono(JsonNode.class)
                        .block())
                .filter(json -> json.has("values"))
                .map(json -> {
                    List<List<String>> out = new ArrayList<>();
                    for (JsonNode rowNode : json.get("values")) {
                        List<String> row = new ArrayList<>();
                        for (JsonNode cellNode : rowNode) {
                            row.add(cellNode.asText(""));
                        }
                        out.add(row);
                    }
                    return out;
                })
                .orElseGet(List::of);
    }

    private Optional<LocalDate> parseDate(String raw) {
        try {
            return Optional.of(LocalDate.parse(raw, DATE_VN));
        } catch (DateTimeParseException ex) {
            return Optional.empty();
        }
    }

    private Optional<LocalTime> parseTime(String raw) {
        try {
            return Optional.of(LocalTime.parse(raw, TIME_24));
        } catch (DateTimeParseException ex) {
            return Optional.empty();
        }
    }

    private Optional<Long> parsePrice(String raw) {
        try {
            String digits = raw.replace(".", "").replace(",", "").replace("đ", "").trim();
            long val = Long.parseLong(digits);
            return val > 0 ? Optional.of(val) : Optional.empty();
        } catch (NumberFormatException ex) {
            return Optional.empty();
        }
    }

    private SlotStatus parseSheetStatus(String raw) {
        String normalized = Optional.ofNullable(raw).map(s -> s.trim().toUpperCase()).orElse("");
        return (normalized.equals("DONG") || normalized.equals("ĐÓNG") || normalized.equals("CLOSED"))
                ? SlotStatus.CLOSED
                : SlotStatus.OPEN;
    }

    private String cell(List<String> row, int index) {
        return index < row.size() ? Optional.ofNullable(row.get(index)).map(String::trim).orElse("") : "";
    }

    private String extractSpreadsheetId(String urlOrId) {
        Matcher m = SPREADSHEET_ID_PATTERN.matcher(urlOrId.trim());
        return m.find() ? m.group(1) : urlOrId.trim();
    }

    private SheetSyncDtos.RowErrorDto rowError(int rowNumber, String col, String message) {
        return SheetSyncDtos.RowErrorDto.builder()
                .rowNumber(rowNumber)
                .column(col)
                .message(message)
                .build();
    }

    private SheetSyncDtos.SheetConnectionDto toDto(SheetConnection conn) {
        String fieldName = fieldRepository.findById(conn.getFieldId()).map(Field::getName).orElse("");
        List<SheetSyncDtos.SyncLogDto> logs = syncLogRepository.findTop20ByConnectionIdOrderByAtDesc(conn.getId())
                .stream()
                .map(l -> SheetSyncDtos.SyncLogDto.builder()
                        .id(l.getId())
                        .direction(l.getDirection())
                        .rowsOk(l.getRowsOk())
                        .rowsError(l.getRowsError())
                        .errors(extractRowErrors(l.getDetail()))
                        .at(l.getAt())
                        .build())
                .toList();

        return SheetSyncDtos.SheetConnectionDto.builder()
                .id(conn.getId())
                .fieldId(conn.getFieldId())
                .fieldName(fieldName)
                .spreadsheetUrl("https://docs.google.com/spreadsheets/d/" + conn.getSpreadsheetId() + "/edit")
                .spreadsheetId(conn.getSpreadsheetId())
                .tabName(conn.getTabName())
                .availableTabs(List.of(conn.getTabName()))
                .googleEmail(conn.getGoogleEmail())
                .status(conn.getStatus())
                .lastPullAt(conn.getLastPullAt())
                .lastError(conn.getLastError())
                .logs(logs)
                .build();
    }

    private List<SheetSyncDtos.RowErrorDto> extractRowErrors(Map<String, Object> detail) {
        return Optional.ofNullable(detail)
                .map(d -> d.get("errors"))
                .filter(List.class::isInstance)
                .map(list -> ((List<?>) list).stream()
                        .filter(Map.class::isInstance)
                        .map(item -> (Map<?, ?>) item)
                        .map(map -> SheetSyncDtos.RowErrorDto.builder()
                                .rowNumber(map.get("rowNumber") instanceof Number n ? n.intValue() : 0)
                                .column(Optional.ofNullable(map.get("column")).map(Object::toString).orElse(""))
                                .message(Optional.ofNullable(map.get("message")).map(Object::toString).orElse(""))
                                .build())
                        .toList())
                .orElseGet(List::of);
    }
}
