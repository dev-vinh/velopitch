package com.velopitch.blog.web;

import com.velopitch.blog.service.BlogService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class BlogController {

    private final BlogService blogService;

    public record CreateBlogRequest(
            @NotBlank @Size(max = 255) String title,
            @NotBlank @Size(max = 200) String slug,
            @NotBlank String kind,
            @Size(max = 320) String excerpt,
            @NotBlank String body,
            UUID fieldId
    ) {}

    public record UpdateBlogStatusRequest(@NotBlank String status) {}

    @GetMapping("/blog")
    public List<BlogService.BlogPostDto> listPublic() {
        return blogService.listPublic();
    }

    @GetMapping("/blog/{slug}")
    public BlogService.BlogPostDto getBySlug(@PathVariable String slug) {
        return blogService.getBySlug(slug);
    }

    @GetMapping("/admin/blog")
    public List<BlogService.BlogPostDto> listAdmin() {
        return blogService.listAllForAdmin();
    }

    @PostMapping("/admin/blog")
    @ResponseStatus(HttpStatus.CREATED)
    public BlogService.BlogPostDto create(@Valid @RequestBody CreateBlogRequest req,
                                          Authentication auth,
                                          HttpServletRequest httpReq) {
        return blogService.createPost(
                UUID.fromString(auth.getName()),
                req.title(), req.slug(), req.kind(), req.excerpt(), req.body(), req.fieldId(),
                httpReq.getRemoteAddr()
        );
    }

    @PatchMapping("/admin/blog/{id}")
    public BlogService.BlogPostDto updateStatus(@PathVariable UUID id,
                                                @Valid @RequestBody UpdateBlogStatusRequest req,
                                                Authentication auth,
                                                HttpServletRequest httpReq) {
        return blogService.updateStatus(UUID.fromString(auth.getName()), id, req.status(), httpReq.getRemoteAddr());
    }
}
