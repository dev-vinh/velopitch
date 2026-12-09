package com.velopitch.field.web;

import com.velopitch.field.domain.PitchType;
import com.velopitch.field.service.FieldService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class FieldController {

    private final FieldService fieldService;

    @GetMapping("/fields")
    public Page<FieldDtos.FieldDto> listFields(@RequestParam(required = false) String district,
                                               @RequestParam(required = false) PitchType pitchType,
                                               @RequestParam(required = false) String search,
                                               Pageable pageable) {
        List<FieldDtos.FieldDto> all = fieldService.listPublicFields(district, pitchType, search);
        int start = (int) Math.min(pageable.getOffset(), all.size());
        int end = Math.min(start + pageable.getPageSize(), all.size());
        return new PageImpl<>(all.subList(start, end), pageable, all.size());
    }

    @GetMapping("/fields/{id}")
    public FieldDtos.FieldDto getField(@PathVariable UUID id) {
        return fieldService.getField(id);
    }

    @GetMapping("/owner/fields")
    public List<FieldDtos.FieldDto> listOwnerFields(Authentication auth) {
        return fieldService.listOwnerFields(UUID.fromString(auth.getName()));
    }

    @PostMapping("/owner/fields")
    @ResponseStatus(HttpStatus.CREATED)
    public FieldDtos.FieldDto createField(@Valid @RequestBody FieldDtos.CreateFieldRequest req,
                                          Authentication auth) {
        return fieldService.createField(UUID.fromString(auth.getName()), req);
    }

    @PostMapping("/owner/fields/{fieldId}/pitches")
    @ResponseStatus(HttpStatus.CREATED)
    public FieldDtos.PitchDto createPitch(@PathVariable UUID fieldId,
                                          @Valid @RequestBody FieldDtos.CreatePitchRequest req,
                                          Authentication auth) {
        return fieldService.createPitch(UUID.fromString(auth.getName()), fieldId, req);
    }

    @PatchMapping("/owner/pitches/{pitchId}")
    public FieldDtos.PitchDto updatePitch(@PathVariable UUID pitchId,
                                          @Valid @RequestBody FieldDtos.UpdatePitchRequest req,
                                          Authentication auth) {
        return fieldService.updatePitch(UUID.fromString(auth.getName()), pitchId, req);
    }
}
