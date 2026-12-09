package com.velopitch.blog.domain;

import com.velopitch.common.entity.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "blog_posts")
public class BlogPost extends BaseEntity {

    @Id
    private UUID id;

    @Column(nullable = false, length = 20)
    private String kind;

    @Column(nullable = false, unique = true, length = 200)
    private String slug;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(name = "meta_description", length = 320)
    private String metaDescription;

    @Column(name = "body_html", nullable = false, columnDefinition = "text")
    private String bodyHtml;

    @Column(name = "field_id")
    private UUID fieldId;

    @Column(name = "generated_by_model", length = 80)
    private String generatedByModel;

    @Builder.Default
    @Column(nullable = false, length = 20)
    private String status = "PUBLISHED";

    @Builder.Default
    @Column(name = "published_at", nullable = false)
    private Instant publishedAt = Instant.now();
}
