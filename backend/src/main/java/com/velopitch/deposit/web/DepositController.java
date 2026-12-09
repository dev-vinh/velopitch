package com.velopitch.deposit.web;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.deposit.domain.PaymentMethod;
import com.velopitch.deposit.service.DepositService;
import com.velopitch.deposit.service.MatchSseService;
import com.velopitch.match.domain.Match;
import com.velopitch.match.service.MatchService;
import com.velopitch.match.web.MatchDtos;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/matches")
@RequiredArgsConstructor
public class DepositController {

    private final DepositService depositService;
    private final MatchService matchService;
    private final MatchSseService sseService;

    @PostMapping("/{code}/deposits/qr")
    public DepositDtos.QrDepositResponse createQr(@PathVariable String code, Authentication auth) {
        return depositService.createOrGetDepositQr(code, UUID.fromString(auth.getName()));
    }

    @PostMapping("/{code}/deposits/pay")
    public MatchDtos.MatchDto payDeposit(@PathVariable String code,
                                         @Valid @RequestBody DepositDtos.PayDepositRequest req,
                                         Authentication auth) {
        UUID userId = UUID.fromString(auth.getName());
        if (req.method() == PaymentMethod.WALLET) {
            Match updated = depositService.payDepositWithWallet(code, userId);
            return matchService.toDto(updated, userId);
        }
        throw new BusinessException(ErrorCode.VALIDATION_ERROR,
                "Thanh toán VietQR được xác nhận tự động qua webhook PayOS. Hãy gọi POST /deposits/qr để lấy mã QR.");
    }

    @GetMapping(value = "/{code}/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamMatchDepositStatus(@PathVariable String code) {
        return sseService.subscribe(code);
    }
}
