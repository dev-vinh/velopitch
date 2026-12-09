package com.velopitch.points.job;

import com.velopitch.identity.domain.ApprovalStatus;
import com.velopitch.identity.domain.OwnerProfile;
import com.velopitch.identity.repo.OwnerProfileRepository;
import com.velopitch.points.service.PointsService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Grants 100 monthly free points to all APPROVED owners on the 1st day of each month (VN timezone).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class MonthlyFreePointsJob {

    private final OwnerProfileRepository ownerProfileRepository;
    private final PointsService pointsService;

    @Scheduled(cron = "0 5 0 1 * *", zone = "Asia/Ho_Chi_Minh")
    @SchedulerLock(name = "monthly_free_points_job", lockAtLeastFor = "PT1M", lockAtMostFor = "PT10M")
    public void run() {
        List<OwnerProfile> approved = ownerProfileRepository.findByApprovalStatusOrderByCreatedAtAsc(ApprovalStatus.APPROVED);
        for (OwnerProfile profile : approved) {
            pointsService.grantMonthlyFreePointsForOwner(profile.getUserId());
        }
        log.info("MonthlyFreePointsJob processed {} approved owners", approved.size());
    }
}
