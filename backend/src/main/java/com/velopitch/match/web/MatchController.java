package com.velopitch.match.web;

import com.velopitch.field.domain.PitchType;
import com.velopitch.match.domain.MatchStatus;
import com.velopitch.match.service.MatchService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class MatchController {

    private final MatchService matchService;

    @GetMapping("/matches")
    public List<MatchDtos.MatchDto> listMatches(
            @RequestParam(required = false) String district,
            @RequestParam(required = false) PitchType pitchType,
            @RequestParam(required = false) String date,
            @RequestParam(required = false) String timeSlot,
            @RequestParam(required = false) Long maxPrice,
            @RequestParam(required = false) String split,
            @RequestParam(required = false) MatchStatus status,
            @RequestParam(required = false) String search,
            Authentication auth) {
        UUID viewerId = Optional.ofNullable(auth).map(Authentication::getName).map(UUID::fromString).orElse(null);
        return matchService.listMatches(district, pitchType, date, timeSlot, maxPrice, split, status, search, viewerId);
    }

    @GetMapping("/matches/me")
    public List<MatchDtos.MatchDto> myMatches(Authentication auth) {
        return matchService.listMyMatches(UUID.fromString(auth.getName()));
    }

    @GetMapping("/matches/{code}")
    public MatchDtos.MatchDto getMatch(@PathVariable String code, Authentication auth) {
        UUID viewerId = Optional.ofNullable(auth).map(Authentication::getName).map(UUID::fromString).orElse(null);
        return matchService.getMatchByCode(code, viewerId);
    }

    @PostMapping("/matches")
    @ResponseStatus(HttpStatus.CREATED)
    public MatchDtos.MatchDto createPlayerMatch(@Valid @RequestBody MatchDtos.CreatePlayerMatchRequest req,
                                                Authentication auth) {
        return matchService.createPlayerMatch(UUID.fromString(auth.getName()), req);
    }

    @PostMapping({"/matches/{idOrCode}/accept", "/matches/{idOrCode}/join"})
    public MatchDtos.MatchDto acceptMatch(@PathVariable String idOrCode,
                                          @Valid @RequestBody MatchDtos.AcceptMatchRequest req,
                                          Authentication auth) {
        return matchService.acceptMatch(idOrCode, req.teamId(), UUID.fromString(auth.getName()));
    }

    @DeleteMapping("/matches/{idOrCode}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void withdrawOpenMatch(@PathVariable String idOrCode, Authentication auth) {
        matchService.withdrawOpenMatch(idOrCode, UUID.fromString(auth.getName()));
    }

    @PostMapping("/matches/{code}/cancel")
    public MatchDtos.MatchDto cancelMatch(@PathVariable String code,
                                          @RequestBody(required = false) MatchDtos.CancelMatchRequest req,
                                          Authentication auth) {
        String reason = Optional.ofNullable(req).map(MatchDtos.CancelMatchRequest::reason).orElse(null);
        return matchService.cancelMatch(code, UUID.fromString(auth.getName()), reason);
    }

    @GetMapping("/owner/matches")
    public List<MatchDtos.MatchDto> listOwnerMatches(Authentication auth) {
        return matchService.listOwnerMatches(UUID.fromString(auth.getName()));
    }

    @PostMapping("/owner/matches")
    @ResponseStatus(HttpStatus.CREATED)
    public MatchDtos.MatchDto createOwnerMatch(@Valid @RequestBody MatchDtos.CreateOwnerMatchRequest req,
                                               Authentication auth) {
        return matchService.createOwnerMatch(UUID.fromString(auth.getName()), req);
    }

    @PostMapping("/owner/matches/{code}/no-show")
    public MatchDtos.MatchDto reportNoShow(@PathVariable String code,
                                           @Valid @RequestBody MatchDtos.ReportNoShowRequest req,
                                           Authentication auth,
                                           HttpServletRequest httpReq) {
        return matchService.reportNoShow(UUID.fromString(auth.getName()), code, req.side(), httpReq.getRemoteAddr());
    }

    @PostMapping("/owner/matches/{code}/complete")
    public MatchDtos.MatchDto confirmComplete(@PathVariable String code, Authentication auth) {
        return matchService.completeMatchByCode(code, UUID.fromString(auth.getName()));
    }
}
