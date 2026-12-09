package com.velopitch.blog.repo;

import com.velopitch.blog.domain.BlogPost;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface BlogPostRepository extends JpaRepository<BlogPost, UUID> {
    List<BlogPost> findByStatusOrderByPublishedAtDesc(String status);
    List<BlogPost> findAllByOrderByPublishedAtDesc();
    Optional<BlogPost> findBySlug(String slug);
    boolean existsBySlug(String slug);
}
