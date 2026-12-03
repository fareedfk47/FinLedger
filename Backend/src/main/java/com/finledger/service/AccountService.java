package com.finledger.service;

import com.finledger.entity.Account;
import com.finledger.entity.User;
import com.finledger.exception.ApiException;
import com.finledger.repository.AccountRepository;
import com.finledger.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.util.*;

@Service
public class AccountService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private final AccountRepository accountRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;
    private final PasswordEncoder passwordEncoder;

    public AccountService(AccountRepository accountRepository, UserRepository userRepository,
                          AuditService auditService, PasswordEncoder passwordEncoder) {
        this.accountRepository = accountRepository;
        this.userRepository = userRepository;
        this.auditService = auditService;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public Map<String, Object> createAccount(UUID userId, String requestedType, String pin, String ip, String userAgent) {
        if (requestedType != null && !Set.of("savings", "current").contains(requestedType)) {
            throw new ApiException(400, "Account type must be savings or current");
        }
        String validPin = validatePin(pin);
        String accountType = requestedType != null ? requestedType : "savings";

        if (accountRepository.existsByUserIdAndAccountTypeAndStatusIn(userId, accountType, List.of("active", "blocked"))) {
            throw new ApiException(409, "You already have an active or blocked " + accountType + " account");
        }

        Account account = new Account();
        account.setUserId(userId);
        account.setAccountNumber(generateUniqueAccountNumber());
        account.setAccountType(accountType);
        account.setCurrency("INR");
        account.setBalance(BigDecimal.ZERO);
        account.setStatus("active");
        account.setPinHash(passwordEncoder.encode(validPin));
        account = accountRepository.save(account);

        auditService.createAuditLog(userId, "ACCOUNT_CREATED", "account", account.getId(),
                "Account " + account.getAccountNumber() + " created", null, ip, userAgent);

        return toMap(account);
    }

    @Transactional
    public Map<String, Object> updatePin(UUID userId, String accountNumber, String currentPin,
                                         String newPin, String ip, String userAgent) {
        Account account = accountRepository.findByAccountNumberAndUserId(accountNumber, userId)
                .orElseThrow(() -> new ApiException(404, "Account not found"));
        if ("closed".equals(account.getStatus())) throw new ApiException(400, "Account is closed");

        if (account.getPinHash() != null) {
            if (currentPin == null || currentPin.trim().isEmpty()
                    || !passwordEncoder.matches(currentPin.trim(), account.getPinHash())) {
                throw new ApiException(401, "Current PIN is incorrect");
            }
        }

        account.setPinHash(passwordEncoder.encode(validatePin(newPin)));
        account = accountRepository.save(account);
        auditService.createAuditLog(userId, "ACCOUNT_PIN_UPDATED", "account", account.getId(),
                "Account PIN updated for " + accountNumber, null, ip, userAgent);
        return toMap(account);
    }

    public Map<String, Object> getMyAccounts(UUID userId) {
        User user = userRepository.findById(userId).orElse(null);
        List<Map<String, Object>> accounts = accountRepository.findByUserId(userId).stream()
                .map(this::toMap)
                .toList();

        return Map.of(
                "message", "Accounts fetched successfully",
                "status", "Success",
                "user", Map.of(
                        "name", user != null ? user.getName() : "",
                        "email", user != null ? user.getEmail() : ""
                ),
                "accounts", accounts
        );
    }

    public Map<String, Object> getAccountByNumber(UUID userId, String accountNumber) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(404, "User not found"));
        Account account = accountRepository.findByAccountNumberAndUserId(accountNumber, userId)
                .orElseThrow(() -> new ApiException(404, "Account not found"));

        return Map.of(
                "message", "Account fetched successfully",
                "status", "Success",
                "user", Map.of(
                        "name", user.getName(),
                        "email", user.getEmail()
                ),
                "account", toMap(account)
        );
    }

    @Transactional
    public Map<String, Object> blockAccount(UUID actorId, String accountNumber, String ip, String userAgent) {
        requireRole(actorId, Set.of("manager", "admin"));
        Account account = accountRepository.findByAccountNumberForUpdate(accountNumber)
                .orElseThrow(() -> new ApiException(404, "Account not found"));

        if ("closed".equals(account.getStatus())) throw new ApiException(400, "Account is closed");
        if ("blocked".equals(account.getStatus())) throw new ApiException(400, "Account is already blocked");

        account.setStatus("blocked");
        account = accountRepository.save(account);
        auditService.createAuditLog(actorId, "ACCOUNT_BLOCKED", "account", account.getId(),
                "Account " + accountNumber + " blocked", null, ip, userAgent);
        return toMap(account);
    }

    @Transactional
    public Map<String, Object> unblockAccount(UUID actorId, String accountNumber, String ip, String userAgent) {
        requireRole(actorId, Set.of("manager", "admin"));
        Account account = accountRepository.findByAccountNumberForUpdate(accountNumber)
                .orElseThrow(() -> new ApiException(404, "Account not found"));

        if ("closed".equals(account.getStatus())) throw new ApiException(400, "Account is closed");
        if ("active".equals(account.getStatus())) throw new ApiException(400, "Account is already active");

        account.setStatus("active");
        account = accountRepository.save(account);
        auditService.createAuditLog(actorId, "ACCOUNT_UNBLOCKED", "account", account.getId(),
                "Account " + accountNumber + " unblocked", null, ip, userAgent);
        return toMap(account);
    }

    @Transactional
    public Map<String, Object> closeAccount(UUID actorId, String accountNumber, String ip, String userAgent) {
        requireRole(actorId, Set.of("admin"));
        Account account = accountRepository.findByAccountNumberForUpdate(accountNumber)
                .orElseThrow(() -> new ApiException(404, "Account not found"));

        if ("closed".equals(account.getStatus())) throw new ApiException(400, "Account is already closed");
        if (account.getBalance().compareTo(BigDecimal.ZERO) != 0) {
            throw new ApiException(400, "Account cannot be closed while balance is not zero");
        }

        account.setStatus("closed");
        account = accountRepository.save(account);
        auditService.createAuditLog(actorId, "ACCOUNT_CLOSED", "account", account.getId(),
                "Account " + accountNumber + " closed", null, ip, userAgent);
        return toMap(account);
    }

    private void requireRole(UUID userId, Set<String> allowedRoles) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(401, "User not found"));
        if (!allowedRoles.contains(user.getRole())) {
            throw new ApiException(403, "Forbidden. You do not have permission to perform this action.");
        }
    }

    private String generateUniqueAccountNumber() {
        String num;
        do {
            long val = 100_000_000_000L + (Math.abs(RANDOM.nextLong()) % 900_000_000_000L);
            num = Long.toString(val);
        } while (accountRepository.existsByAccountNumber(num));
        return num;
    }

    private String validatePin(String pin) {
        String trimmed = pin != null ? pin.trim() : "";
        if (!trimmed.matches("^\\d{4,6}$")) {
            throw new ApiException(400, "PIN must be 4 to 6 digits");
        }
        return trimmed;
    }

    private Map<String, Object> toMap(Account a) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("_id", a.getId().toString());
        m.put("id", a.getId().toString());
        m.put("accountNumber", a.getAccountNumber());
        m.put("accountType", a.getAccountType());
        m.put("currency", a.getCurrency());
        m.put("balance", a.getBalance());
        m.put("status", a.getStatus());
        m.put("pinSet", a.getPinHash() != null);
        m.put("createdAt", a.getCreatedAt());
        m.put("updatedAt", a.getUpdatedAt());
        return m;
    }
}
