package com.velopitch.identity.web;

import com.velopitch.common.config.JwtProperties;
import com.velopitch.identity.service.AuthService;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.Arrays;
import java.util.Optional;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class AuthController {

    public static final String REFRESH_COOKIE_NAME = "vp_refresh_token";

    private final AuthService authService;
    private final JwtProperties jwtProperties;

    @PostMapping("/auth/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthDtos.AuthResponse register(@Valid @RequestBody AuthDtos.RegisterRequest request,
                                          HttpServletRequest httpReq,
                                          HttpServletResponse httpRes) {
        AuthDtos.AuthResult result = authService.register(request, httpReq.getHeader(HttpHeaders.USER_AGENT));
        writeRefreshCookie(httpRes, result.rawRefreshToken(), Duration.ofDays(jwtProperties.getRefreshTtlDays()));
        return result.response();
    }

    @PostMapping("/auth/login")
    public AuthDtos.AuthResponse login(@Valid @RequestBody AuthDtos.LoginRequest request,
                                       HttpServletRequest httpReq,
                                       HttpServletResponse httpRes) {
        AuthDtos.AuthResult result = authService.login(request, extractClientIp(httpReq), httpReq.getHeader(HttpHeaders.USER_AGENT));
        writeRefreshCookie(httpRes, result.rawRefreshToken(), Duration.ofDays(jwtProperties.getRefreshTtlDays()));
        return result.response();
    }

    @PostMapping("/auth/refresh")
    public AuthDtos.AuthResponse refresh(HttpServletRequest httpReq, HttpServletResponse httpRes) {
        String rawRefresh = readRefreshCookie(httpReq).orElse(null);
        AuthDtos.AuthResult result = authService.refresh(rawRefresh, httpReq.getHeader(HttpHeaders.USER_AGENT));
        writeRefreshCookie(httpRes, result.rawRefreshToken(), Duration.ofDays(jwtProperties.getRefreshTtlDays()));
        return result.response();
    }

    @PostMapping("/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void logout(HttpServletRequest httpReq, HttpServletResponse httpRes) {
        readRefreshCookie(httpReq).ifPresent(authService::logout);
        writeRefreshCookie(httpRes, "", Duration.ZERO);
    }

    @GetMapping("/me")
    public AuthDtos.UserSummary me(Authentication authentication) {
        return authService.getMe(UUID.fromString(authentication.getName()));
    }

    @PatchMapping("/me")
    public AuthDtos.UserSummary updateMe(@Valid @RequestBody AuthDtos.UpdateProfileRequest request,
                                         Authentication authentication) {
        return authService.updateProfile(UUID.fromString(authentication.getName()), request);
    }

    private void writeRefreshCookie(HttpServletResponse response, String value, Duration maxAge) {
        ResponseCookie cookie = ResponseCookie.from(REFRESH_COOKIE_NAME, value)
                .httpOnly(true)
                .secure(jwtProperties.isCookieSecure())
                .sameSite("Lax")
                .path("/api/v1/auth")
                .maxAge(maxAge)
                .build();
        response.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
    }

    private Optional<String> readRefreshCookie(HttpServletRequest request) {
        return Optional.ofNullable(request.getCookies())
                .stream()
                .flatMap(Arrays::stream)
                .filter(c -> REFRESH_COOKIE_NAME.equals(c.getName()))
                .map(Cookie::getValue)
                .findFirst();
    }

    private String extractClientIp(HttpServletRequest request) {
        return Optional.ofNullable(request.getHeader("X-Forwarded-For"))
                .filter(s -> !s.isBlank())
                .map(xff -> xff.split(",")[0].trim())
                .orElseGet(request::getRemoteAddr);
    }
}
