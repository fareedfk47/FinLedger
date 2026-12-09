package com.finledger.controller;

import com.finledger.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.Duration;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    @Value("${app.cookie.secure:false}")
    private boolean cookieSecure;

    @Value("${app.cookie.same-site:Strict}")
    private String cookieSameSite;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/register")
    public ResponseEntity<Map<String, Object>> register(@RequestBody RegisterRequest body, HttpServletRequest req) {
        var result = authService.register(
                body.email(), body.name(), body.password(), body.confirmPassword(),
                req.getRemoteAddr(), req.getHeader("User-Agent"));

        return ResponseEntity.status(201)
                .header(HttpHeaders.SET_COOKIE, buildTokenCookie(result.token(), Duration.ofHours(24)).toString())
                .body(Map.of(
                        "message", "User registered successfully",
                        "status", "Success",
                        "user", result.user()
                ));
    }

    @PostMapping("/login")
    public ResponseEntity<Map<String, Object>> login(@RequestBody LoginRequest body, HttpServletRequest req) {
        var result = authService.login(
                body.email(), body.password(),
                req.getRemoteAddr(), req.getHeader("User-Agent"));

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildTokenCookie(result.token(), Duration.ofHours(24)).toString())
                .body(Map.of(
                        "message", "Login successful",
                        "status", "Success",
                        "user", result.user()
                ));
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, Object>> logout(@AuthenticationPrincipal UUID userId, HttpServletRequest req) {
        authService.logout(userId, req.getRemoteAddr(), req.getHeader("User-Agent"));

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, buildTokenCookie("", Duration.ZERO).toString())
                .body(Map.of(
                        "message", "Logout successful",
                        "status", "Success"
                ));
    }

    private ResponseCookie buildTokenCookie(String value, Duration maxAge) {
        return ResponseCookie.from("token", value)
                .httpOnly(true)
                .secure(cookieSecure)
                .sameSite(cookieSameSite)
                .path("/")
                .maxAge(maxAge)
                .build();
    }

    public record RegisterRequest(String email, String name, String password, String confirmPassword) {}
    public record LoginRequest(String email, String password) {}
}
