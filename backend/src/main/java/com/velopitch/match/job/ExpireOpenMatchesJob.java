package com.velopitch.match.job;

import com.velopitch.match.service.MatchService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Instant;

/**
 * Expires OPEN matches when less than 4 hours remain before kickoff.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ExpireOpenMatchesJob {

    private final MatchService matchService;

    @Scheduled(fixedDelay = 60_000)
    @SchedulerLock(name = "expire_open_matches_job", lockAtLeastFor = "PT20S", lockAtMostFor = "PT2M")
    public void run() {
        int count = matchService.expireStaleOpenMatches(Instant.now());
        if (count > 0) {
            log.info("ExpireOpenMatchesJob expired {} OPEN matches", count);
        }
    }
}
