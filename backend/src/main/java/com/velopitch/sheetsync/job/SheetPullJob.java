package com.velopitch.sheetsync.job;

import com.velopitch.sheetsync.domain.SheetConnection;
import com.velopitch.sheetsync.repo.SheetConnectionRepository;
import com.velopitch.sheetsync.service.SheetSyncService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Pulls active owner Google Sheets every 5 minutes (1-way read in Phase 1).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SheetPullJob {

    private final SheetConnectionRepository connectionRepository;
    private final SheetSyncService sheetSyncService;

    @Scheduled(fixedDelay = 300_000, initialDelay = 60_000)
    @SchedulerLock(name = "sheet_pull_job", lockAtLeastFor = "PT30S", lockAtMostFor = "PT4M")
    public void run() {
        List<SheetConnection> active = connectionRepository.findByStatus("ACTIVE");
        for (SheetConnection conn : active) {
            sheetSyncService.pullConnectionScheduled(conn);
        }
    }
}
