package com.velopitch.slot.web;

import com.velopitch.field.domain.PitchType;
import com.velopitch.slot.service.SlotService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class SlotController {

    private final SlotService slotService;

    @GetMapping("/slots")
    public List<SlotDtos.SlotDto> listSlots(
            @RequestParam(required = false) UUID fieldId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) PitchType pitchType,
            @RequestParam(defaultValue = "false") boolean onlyOpen) {
        return slotService.listSlots(fieldId, date, pitchType, onlyOpen);
    }

    @PostMapping("/owner/slots")
    @ResponseStatus(HttpStatus.CREATED)
    public SlotDtos.SlotDto createManualSlot(@Valid @RequestBody SlotDtos.CreateSlotRequest req,
                                             Authentication auth) {
        return slotService.createManualSlot(UUID.fromString(auth.getName()), req);
    }

    @PatchMapping("/owner/slots/{id}")
    public SlotDtos.SlotDto updateSlotStatus(@PathVariable UUID id,
                                             @Valid @RequestBody SlotDtos.UpdateSlotStatusRequest req,
                                             Authentication auth) {
        return slotService.updateSlotStatus(UUID.fromString(auth.getName()), id, req.status());
    }
}
