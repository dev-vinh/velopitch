package com.velopitch.blog.service;

import com.velopitch.blog.domain.BlogPost;
import com.velopitch.blog.repo.BlogPostRepository;
import com.velopitch.common.error.BusinessException;
import com.velopitch.common.error.ErrorCode;
import com.velopitch.common.service.AuditLogService;
import com.velopitch.field.domain.Field;
import com.velopitch.field.repo.FieldRepository;
import lombok.Builder;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
@RequiredArgsConstructor
public class BlogService {

    private static final Set<String> VALID_KINDS = Set.of("PLATFORM", "FIELD", "HOT_MATCHES");
    private static final Set<String> VALID_STATUSES = Set.of("PUBLISHED", "UNPUBLISHED");

    private final BlogPostRepository blogPostRepository;
    private final FieldRepository fieldRepository;
    private final AuditLogService auditLogService;

    @Builder
    public record BlogPostDto(
            UUID id,
            String kind,
            String slug,
            String title,
            String metaDescription,
            String excerpt,
            List<String> bodyParagraphs,
            String author,
            int readMinutes,
            int views,
            String coverImage,
            UUID fieldId,
            String status,
            Instant publishedAt
    ) {}

    @Transactional(readOnly = true)
    public List<BlogPostDto> listPublic() {
        return blogPostRepository.findByStatusOrderByPublishedAtDesc("PUBLISHED").stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public BlogPostDto getBySlug(String slug) {
        return blogPostRepository.findBySlug(slug)
                .filter(p -> "PUBLISHED".equals(p.getStatus()))
                .map(this::toDto)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Không tìm thấy bài viết."));
    }

    @Transactional(readOnly = true)
    public List<BlogPostDto> listAllForAdmin() {
        return blogPostRepository.findAllByOrderByPublishedAtDesc().stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public BlogPostDto createPost(UUID adminId,
                                  String title,
                                  String slug,
                                  String kind,
                                  String excerpt,
                                  String body,
                                  UUID fieldId,
                                  String ip) {
        String normalizedSlug = slug.trim().toLowerCase();
        if (!VALID_KINDS.contains(kind)) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Chuyên mục bài viết không hợp lệ.");
        }
        if (blogPostRepository.existsBySlug(normalizedSlug)) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Slug bài viết đã tồn tại.");
        }

        BlogPost post = blogPostRepository.save(BlogPost.builder()
                .id(UUID.randomUUID())
                .kind(kind)
                .slug(normalizedSlug)
                .title(title.trim())
                .metaDescription(Optional.ofNullable(excerpt).map(String::trim).orElse(""))
                .bodyHtml(body.trim())
                .fieldId(fieldId)
                .status("PUBLISHED")
                .publishedAt(Instant.now())
                .build());

        auditLogService.record(adminId, "CREATE_BLOG", "BLOG_POST", post.getId().toString(),
                null, Map.of("slug", post.getSlug(), "title", post.getTitle()), ip);

        return toDto(post);
    }

    @Transactional
    public BlogPostDto updateStatus(UUID adminId, UUID postId, String status, String ip) {
        if (!VALID_STATUSES.contains(status)) {
            throw new BusinessException(ErrorCode.VALIDATION_ERROR, "Trạng thái bài viết phải là PUBLISHED hoặc UNPUBLISHED.");
        }
        BlogPost post = blogPostRepository.findById(postId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
        String before = post.getStatus();
        post.setStatus(status);
        if ("PUBLISHED".equals(status) && post.getPublishedAt() == null) {
            post.setPublishedAt(Instant.now());
        }
        blogPostRepository.save(post);

        auditLogService.record(adminId, "PUBLISHED".equals(status) ? "PUBLISH_BLOG" : "UNPUBLISH_BLOG",
                "BLOG_POST", post.getId().toString(),
                Map.of("status", before), Map.of("status", status), ip);

        return toDto(post);
    }

    private BlogPostDto toDto(BlogPost post) {
        List<String> paragraphs = extractParagraphs(post.getBodyHtml());
        int wordCount = paragraphs.stream()
                .mapToInt(p -> p.trim().isEmpty() ? 0 : p.trim().split("\\s+").length)
                .sum();
        int readMinutes = Math.max(1, (int) Math.ceil(wordCount / 200.0));
        String coverImage = Optional.ofNullable(post.getFieldId())
                .flatMap(fieldRepository::findById)
                .map(Field::getImages)
                .filter(imgs -> imgs != null && !imgs.isEmpty())
                .map(List::getFirst)
                .orElse(null);

        return BlogPostDto.builder()
                .id(post.getId())
                .kind(post.getKind())
                .slug(post.getSlug())
                .title(post.getTitle())
                .metaDescription(Optional.ofNullable(post.getMetaDescription()).orElse(""))
                .excerpt(Optional.ofNullable(post.getMetaDescription())
                        .filter(s -> !s.isBlank())
                        .orElseGet(() -> paragraphs.stream().findFirst().orElse("")))
                .bodyParagraphs(paragraphs)
                .author(Optional.ofNullable(post.getGeneratedByModel())
                        .filter(s -> !s.isBlank())
                        .map(m -> "VeloPitch Editorial (" + m + ")")
                        .orElse("Ban biên tập VeloPitch"))
                .readMinutes(readMinutes)
                .views(0)
                .coverImage(coverImage)
                .fieldId(post.getFieldId())
                .status(post.getStatus())
                .publishedAt(post.getPublishedAt())
                .build();
    }

    private List<String> extractParagraphs(String bodyHtml) {
        if (bodyHtml == null || bodyHtml.isBlank()) {
            return List.of();
        }
        String normalized = bodyHtml
                .replaceAll("(?i)</p>|<br\\s*/?>", "\n")
                .replaceAll("<[^>]+>", "");
        return Arrays.stream(normalized.split("\\r?\\n"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }
}
