package com.velopitch.wallet.web;

import com.velopitch.wallet.service.WalletService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/wallet")
@RequiredArgsConstructor
public class WalletController {

    private final WalletService walletService;

    @GetMapping
    public WalletDtos.WalletSummaryDto getWallet(Authentication auth) {
        return walletService.getWalletSummary(UUID.fromString(auth.getName()));
    }

    @PostMapping("/withdrawals")
    @ResponseStatus(HttpStatus.CREATED)
    public WalletDtos.WithdrawalDto requestWithdrawal(@Valid @RequestBody WalletDtos.CreateWithdrawalRequest req,
                                                      Authentication auth) {
        return walletService.requestWithdrawal(UUID.fromString(auth.getName()), req);
    }
}
