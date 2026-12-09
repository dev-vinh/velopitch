package com.velopitch.field.web;

import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.field.domain.Field;
import com.velopitch.field.repo.FieldRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class FieldController {

    private final FieldRepository fieldRepository;

    public record CreateFieldRequest(
            @NotBlank String name,
            @NotBlank String address,
            @NotBlank String district,
            String description,
            String phonePublic
    ) {}

    @GetMapping("/fields")
    public Page<Field> listFields(@RequestParam(required = false) String district, Pageable pageable) {
        if (district != null && !district.isBlank()) {
            return fieldRepository.findByActiveTrueAndDistrictIgnoreCase(district.trim(), pageable);
        }
        return fieldRepository.findByActiveTrue(pageable);
    }

    @GetMapping("/fields/{id}")
    public Field getField(@PathVariable UUID id) {
        return fieldRepository.findById(id)
                .filter(Field::isActive)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
    }

    @PostMapping("/owner/fields")
    @ResponseStatus(HttpStatus.CREATED)
    public Field createField(@Valid @RequestBody CreateFieldRequest req, Authentication auth) {
        Field field = new Field();
        field.setId(UUID.randomUUID());
        field.setOwnerUserId(UUID.fromString(auth.getName()));
        field.setName(req.name().trim());
        field.setAddress(req.address().trim());
        field.setDistrict(req.district().trim());
        field.setDescription(req.description());
        field.setPhonePublic(req.phonePublic());
        return fieldRepository.save(field);
    }
}
