package com.velopitch.match.job;

import com.velopitch.match.service.MatchService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;

/**
 * Runs every minute to settle CONFIRMED matches whose 20-minute no-show reporting window has passed.
 * Transitions them to COMPLETED, applies escrow deposits to owner payable, and charges reserved owner points.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SettleMatchJob {

    private final MatchService matchService;

    @Scheduled(fixedDelay = 60_000)
    @SchedulerLock(name = "settle_match_job", lockAtLeastFor = "PT20S", lockAtMostFor = "PT2M")
    public void run() {
        int count = matchService.settleElapsedConfirmedMatches(Instant.now());
        if (count > 0) {
            log.info("SettleMatchJob settled {} COMPLETED matches", count);
        }
    }
}
