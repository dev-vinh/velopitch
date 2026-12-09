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
import lombok.Builder;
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

    @Builder
    public record PointPackageDto(UUID id, String name, int points, long price, boolean isActive) {}

    @Builder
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

    @Builder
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
                .map(p -> PointPackageDto.builder()
                        .id(p.getId())
                        .name(p.getName())
                        .points(p.getPoints())
                        .price(p.getPrice())
                        .isActive(p.isActive())
                        .build())
                .toList();
        List<PointTxDto> txs = txRepository.findTop100ByOwnerUserIdOrderByCreatedAtDesc(ownerUserId).stream()
                .map(tx -> PointTxDto.builder()
                        .id(tx.getId())
                        .type(tx.getType().name())
                        .points(tx.getPoints())
                        .fromFree(tx.getFromFree())
                        .fromPaid(tx.getFromPaid())
                        .matchId(tx.getMatchId())
                        .note(tx.getNote())
                        .createdAt(tx.getCreatedAt())
                        .build())
                .toList();

        return OwnerPointsSummaryDto.builder()
                .freePoints(acc.getFreePoints())
                .paidPoints(acc.getPaidPoints())
                .reservedPoints(acc.getReservedPoints())
                .availablePoints(acc.getAvailablePoints())
                .freeResetMonth(acc.getFreeResetMonth().format(MONTH_FMT))
                .packages(pkgs)
                .transactions(txs)
                .build();
    }

    @PostMapping("/purchase")
    public PaymentService.PointPurchaseQrDto purchasePackage(@Valid @RequestBody PurchasePointsRequest req,
                                                             Authentication auth) {
        return paymentService.createPointPackageQr(UUID.fromString(auth.getName()), req.packageId());
    }
}
