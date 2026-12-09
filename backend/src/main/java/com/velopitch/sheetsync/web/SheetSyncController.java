package com.velopitch.sheetsync.web;

import com.velopitch.common.config.AppProperties;
import com.velopitch.sheetsync.service.SheetSyncService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/owner")
@RequiredArgsConstructor
public class SheetSyncController {

    private final SheetSyncService sheetSyncService;
    private final AppProperties appProperties;

    @GetMapping("/sheet-sync")
    public SheetSyncDtos.SheetConnectionDto getConnection(Authentication auth) {
        return sheetSyncService.getConnection(UUID.fromString(auth.getName()));
    }

    @GetMapping("/sheet/oauth-url")
    public SheetSyncDtos.OAuthUrlResponse getOAuthUrl(@RequestParam(required = false) UUID fieldId,
                                                      Authentication auth) {
        return sheetSyncService.buildOAuthUrl(UUID.fromString(auth.getName()), fieldId);
    }

    @GetMapping("/sheet/callback")
    public ResponseEntity<Void> oauthCallback(@RequestParam String code,
                                              @RequestParam String state) {
        sheetSyncService.handleOAuthCallback(code, state);
        URI redirect = URI.create(appProperties.getBaseUrl() + "/chu-san/google-sheet?connected=1");
        return ResponseEntity.status(HttpStatus.FOUND).location(redirect).build();
    }

    @PutMapping("/sheet-sync")
    public SheetSyncDtos.SheetConnectionDto saveConnection(@Valid @RequestBody SheetSyncDtos.UpdateSheetRequest req,
                                                           Authentication auth) {
        return sheetSyncService.saveConnection(UUID.fromString(auth.getName()), req);
    }

    @PostMapping("/sheet-sync/pull")
    public SheetSyncDtos.SheetConnectionDto pullNow(Authentication auth) {
        return sheetSyncService.pullNow(UUID.fromString(auth.getName()));
    }

    @PostMapping("/sheet-sync/import-rows")
    public SheetSyncDtos.SheetConnectionDto importRows(@RequestBody SheetSyncDtos.ImportRowsRequest req,
                                                       Authentication auth) {
        return sheetSyncService.importRowsDirectly(UUID.fromString(auth.getName()), req.rows());
    }
}
