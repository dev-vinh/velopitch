package com.velopitch.deposit.job;

import com.velopitch.deposit.service.DepositService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;

/**
 * Runs every 30 seconds to expire MATCHED matches past the 15-minute payment deadline
 * and refund any already-paid deposit back to the payer's wallet.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ExpireMatchPaymentJob {

    private final DepositService depositService;

    @Scheduled(fixedDelay = 30_000)
    @SchedulerLock(name = "expire_match_payment_job", lockAtLeastFor = "PT10S", lockAtMostFor = "PT2M")
    public void run() {
        int count = depositService.expireOverdueMatchPayments(Instant.now());
        if (count > 0) {
            log.info("ExpireMatchPaymentJob expired {} overdue matches and refunded deposits", count);
        }
    }
}
