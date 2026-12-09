package com.velopitch.settlement.web;

import com.velopitch.settlement.service.SettlementService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/owner/settlements")
@RequiredArgsConstructor
public class OwnerSettlementController {

    private final SettlementService settlementService;

    @GetMapping
    public List<SettlementService.SettlementDto> listMySettlements(Authentication auth) {
        return settlementService.listForOwner(UUID.fromString(auth.getName()));
    }
}
