package com.velopitch.team.web;

import com.velopitch.team.service.TeamService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/teams")
@RequiredArgsConstructor
public class TeamController {

    private final TeamService teamService;

    @GetMapping({"", "/mine"})
    public List<TeamDtos.TeamDto> listMyTeams(Authentication auth) {
        return teamService.listMyTeams(UUID.fromString(auth.getName()));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TeamDtos.TeamDto createTeam(@Valid @RequestBody TeamDtos.CreateTeamRequest req,
                                       Authentication auth) {
        return teamService.createTeam(UUID.fromString(auth.getName()), req);
    }

    @PatchMapping("/{id}")
    public TeamDtos.TeamDto updateTeam(@PathVariable UUID id,
                                       @Valid @RequestBody TeamDtos.UpdateTeamRequest req,
                                       Authentication auth) {
        return teamService.updateTeam(UUID.fromString(auth.getName()), id, req);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deactivateTeam(@PathVariable UUID id, Authentication auth) {
        teamService.deactivateTeam(UUID.fromString(auth.getName()), id);
    }

    @PostMapping("/{id}/members")
    @ResponseStatus(HttpStatus.CREATED)
    public TeamDtos.TeamDto addMember(@PathVariable UUID id,
                                      @Valid @RequestBody TeamDtos.AddMemberRequest req,
                                      Authentication auth) {
        return teamService.addMember(UUID.fromString(auth.getName()), id, req);
    }

    @DeleteMapping("/{id}/members/{memberId}")
    public TeamDtos.TeamDto removeMember(@PathVariable UUID id,
                                         @PathVariable UUID memberId,
                                         Authentication auth) {
        return teamService.removeMember(UUID.fromString(auth.getName()), id, memberId);
    }
}
