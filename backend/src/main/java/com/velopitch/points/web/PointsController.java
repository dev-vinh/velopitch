package com.velopitch.points.web;

import com.velopitch.payment.service.PaymentService;
import com.velopitch.points.domain.PointAccount;
import com.velopitch.points.domain.PointPackage;
import com.velopitch.points.domain.PointTransaction;
import com.velopitch.points.repo.PointPackageRepository;
import com.velopitch.points.repo.PointTransactionRepository;
import com.velopitch.points.service.PointsService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/owner/points")
@RequiredArgsConstructor
public class PointsController {

    private static final DateTimeFormatter MONTH_FMT = DateTimeFormatter.ofPattern("MM/yyyy");

    private final PointsService pointsService;
    private final PointPackageRepository packageRepository;
    private final PointTransactionRepository txRepository;
    private final PaymentService paymentService;

    public record PurchasePointsRequest(@NotNull UUID packageId) {}

    public record PointPackageDto(UUID id, String name, int points, long price, boolean isActive) {}

    public record PointTxDto(
            UUID id,
            String type,
            int points,
            int fromFree,
            int fromPaid,
            UUID matchId,
            String note,
            Instant createdAt
    ) {}

    public record OwnerPointsSummaryDto(
            int freePoints,
            int paidPoints,
            int reservedPoints,
            int availablePoints,
            String freeResetMonth,
            List<PointPackageDto> packages,
            List<PointTxDto> transactions
    ) {}

    @GetMapping
    public OwnerPointsSummaryDto getSummary(Authentication auth) {
        UUID ownerUserId = UUID.fromString(auth.getName());
        PointAccount acc = pointsService.getOrInitAccountForUpdate(ownerUserId);
        List<PointPackageDto> pkgs = packageRepository.findByActiveTrueOrderByPointsAsc().stream()
                .map(p -> new PointPackageDto(p.getId(), p.getName(), p.getPoints(), p.getPrice(), p.isActive()))
                .toList();
        List<PointTxDto> txs = txRepository.findTop100ByOwnerUserIdOrderByCreatedAtDesc(ownerUserId).stream()
                .map(tx -> new PointTxDto(
                        tx.getId(), tx.getType().name(), tx.getPoints(),
                        tx.getFromFree(), tx.getFromPaid(), tx.getMatchId(),
                        tx.getNote(), tx.getCreatedAt()))
                .toList();

        return new OwnerPointsSummaryDto(
                acc.getFreePoints(),
                acc.getPaidPoints(),
                acc.getReservedPoints(),
                acc.getAvailablePoints(),
                acc.getFreeResetMonth().format(MONTH_FMT),
                pkgs,
                txs
        );
    }

    @PostMapping("/purchase")
    public PaymentService.PointPurchaseQrDto purchasePackage(@Valid @RequestBody PurchasePointsRequest req,
                                                             Authentication auth) {
        return paymentService.createPointPackageQr(UUID.fromString(auth.getName()), req.packageId());
    }
}
