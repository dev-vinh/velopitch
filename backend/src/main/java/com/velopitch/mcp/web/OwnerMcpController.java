package com.velopitch.mcp.web;

import com.velopitch.mcp.service.McpKeyService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/owner/mcp/keys")
@RequiredArgsConstructor
public class OwnerMcpController {

    private final McpKeyService mcpKeyService;

    public record CreateKeyRequest(@NotBlank @Size(max = 100) String label) {}

    @GetMapping
    public List<McpKeyService.McpApiKeyDto> listKeys(Authentication auth) {
        return mcpKeyService.listKeys(UUID.fromString(auth.getName()));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public McpKeyService.McpApiKeyDto createKey(@Valid @RequestBody CreateKeyRequest req,
                                                Authentication auth,
                                                HttpServletRequest httpReq) {
        return mcpKeyService.createKey(UUID.fromString(auth.getName()), req.label(), httpReq.getRemoteAddr());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revokeKey(@PathVariable UUID id,
                          Authentication auth,
                          HttpServletRequest httpReq) {
        mcpKeyService.revokeKey(UUID.fromString(auth.getName()), id, httpReq.getRemoteAddr());
    }
}
