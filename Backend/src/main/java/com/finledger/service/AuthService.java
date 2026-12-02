package com.finledger.service;

import com.finledger.entity.User;
import com.finledger.exception.ApiException;
import com.finledger.repository.UserRepository;
import com.finledger.security.JwtService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
public class AuthService {

    private static final Pattern EMAIL_PATTERN =
            Pattern.compile("^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}$");
    private static final Duration LOCKOUT_WINDOW = Duration.ofMinutes(15);
    private static final int MAX_FAILED_ATTEMPTS = 5;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuditService auditService;
    private final EmailService emailService;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder,
                       JwtService jwtService, AuditService auditService, EmailService emailService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.auditService = auditService;
        this.emailService = emailService;
    }

    public AuthResult register(String email, String name, String password, String confirmPassword,
                               String ip, String userAgent) {
        if (isBlank(name) || isBlank(email) || isBlank(password) || isBlank(confirmPassword)) {
            throw new ApiException(400, "Name, email, password and confirm password are required");
        }
        String cleanEmail = email.trim().toLowerCase();
        String cleanName = name.trim();
        if (!EMAIL_PATTERN.matcher(cleanEmail).matches()) {
            throw new ApiException(400, "Please fill a valid email address");
        }
        if (cleanName.length() < 3 || cleanName.length() > 50) {
            throw new ApiException(400, "Name must be between 3 and 50 characters");
        }
        if (password.length() < 6) {
            throw new ApiException(400, "Password must be at least 6 characters");
        }
        if (!password.equals(confirmPassword)) {
            throw new ApiException(400, "Password and confirm password do not match");
        }
        if (userRepository.findByEmail(cleanEmail).isPresent()) {
            throw new ApiException(409, "Email already exists");
        }

        User user = new User();
        user.setEmail(cleanEmail);
        user.setName(cleanName);
        user.setPassword(passwordEncoder.encode(password));
        user.setRole("user");
        user = userRepository.save(user);

        auditService.createAuditLog(user.getId(), "ACCOUNT_CREATED", "auth", user.getId(),
                "User account created successfully", user.getEmail(), ip, userAgent);
        emailService.sendRegistrationEmail(user.getEmail(), user.getName());

        String token = jwtService.generateToken(user.getId(), user.getRole());
        return new AuthResult(token, Map.of(
                "id", user.getId(),
                "email", user.getEmail(),
                "name", user.getName()
        ));
    }

    public AuthResult login(String email, String password, String ip, String userAgent) {
        if (isBlank(email) || isBlank(password)) {
            throw new ApiException(400, "Email and password are required");
        }
        String cleanEmail = email.trim().toLowerCase();
        User user = userRepository.findByEmail(cleanEmail).orElse(null);

        if (user == null) {
            auditService.createAuditLog(null, "LOGIN_FAILED", "auth", null,
                    "Login failed: user not found", cleanEmail, ip, userAgent);
            throw new ApiException(401, "Invalid email or password");
        }

        if (user.getFailedLoginAt() != null &&
                Duration.between(user.getFailedLoginAt(), Instant.now()).compareTo(LOCKOUT_WINDOW) >= 0) {
            user.setFailedLoginAttempts(0);
            user.setFailedLoginAt(null);
            user = userRepository.save(user);
        }

        if (user.getFailedLoginAttempts() >= MAX_FAILED_ATTEMPTS) {
            auditService.createAuditLog(user.getId(), "LOGIN_FAILED", "auth", user.getId(),
                    "Login blocked: too many failed attempts", user.getEmail(), ip, userAgent);
            throw new ApiException(429, "Too many failed login attempts. Please try again later.");
        }

        if (!passwordEncoder.matches(password, user.getPassword())) {
            if (user.getFailedLoginAttempts() == 0) {
                user.setFailedLoginAt(Instant.now());
            }
            user.setFailedLoginAttempts(user.getFailedLoginAttempts() + 1);
            user = userRepository.save(user);

            auditService.createAuditLog(user.getId(), "LOGIN_FAILED", "auth", user.getId(),
                    "Login failed: incorrect password", user.getEmail(), ip, userAgent);

            if (user.getFailedLoginAttempts() >= MAX_FAILED_ATTEMPTS) {
                throw new ApiException(429, "Too many failed login attempts. Please try again later.");
            }
            throw new ApiException(401, "Invalid email or password");
        }

        user.setFailedLoginAttempts(0);
        user.setFailedLoginAt(null);
        user = userRepository.save(user);

        auditService.createAuditLog(user.getId(), "LOGIN", "auth", user.getId(),
                "User logged in successfully", user.getEmail(), ip, userAgent);

        String token = jwtService.generateToken(user.getId(), user.getRole());
        return new AuthResult(token, Map.of(
                "id", user.getId(),
                "email", user.getEmail(),
                "name", user.getName()
        ));
    }

    public void logout(UUID userId, String ip, String userAgent) {
        auditService.createAuditLog(userId, "LOGOUT", "auth", userId,
                "User logged out successfully", null, ip, userAgent);
    }

    private static boolean isBlank(String val) {
        return val == null || val.trim().isEmpty();
    }

    public record AuthResult(String token, Map<String, Object> user) {}
}
