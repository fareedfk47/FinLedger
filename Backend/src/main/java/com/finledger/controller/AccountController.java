package com.finledger.controller;

import com.finledger.service.AccountService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/accounts")
public class AccountController {

    private final AccountService accountService;

    public AccountController(AccountService accountService) {
        this.accountService = accountService;
    }

    @PostMapping
    public ResponseEntity<Map<String, Object>> createAccount(
            @AuthenticationPrincipal UUID userId,
            @RequestBody(required = false) CreateAccountRequest body,
            HttpServletRequest req) {
        String accountType = body != null ? body.accountType() : null;
        String pin = body != null ? body.pin() : null;
        Map<String, Object> account = accountService.createAccount(
                userId, accountType, pin, req.getRemoteAddr(), req.getHeader("User-Agent"));
        return ResponseEntity.status(201).body(Map.of(
                "message", "Account created successfully",
                "status", "Success",
                "account", account
        ));
    }

    @PatchMapping("/{accountNumber}/pin")
    public ResponseEntity<Map<String, Object>> updatePin(
            @AuthenticationPrincipal UUID userId,
            @PathVariable String accountNumber,
            @RequestBody(required = false) UpdatePinRequest body,
            HttpServletRequest req) {
        String currentPin = body != null ? body.currentPin() : null;
        String newPin = body != null ? body.newPin() : null;
        return ResponseEntity.ok(Map.of(
                "message", "Account PIN updated successfully",
                "status", "Success",
                "account", accountService.updatePin(userId, accountNumber, currentPin, newPin, req.getRemoteAddr(), req.getHeader("User-Agent"))
        ));
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> getMyAccounts(@AuthenticationPrincipal UUID userId) {
        return ResponseEntity.ok(accountService.getMyAccounts(userId));
    }

    @GetMapping("/{accountNumber}")
    public ResponseEntity<Map<String, Object>> getAccountByNumber(
            @AuthenticationPrincipal UUID userId,
            @PathVariable String accountNumber) {
        return ResponseEntity.ok(accountService.getAccountByNumber(userId, accountNumber));
    }

    @PatchMapping("/{accountNumber}/block")
    public ResponseEntity<Map<String, Object>> blockAccount(
            @AuthenticationPrincipal UUID userId,
            @PathVariable String accountNumber,
            HttpServletRequest req) {
        return ResponseEntity.ok(Map.of(
                "message", "Account blocked successfully",
                "status", "Success",
                "account", accountService.blockAccount(userId, accountNumber, req.getRemoteAddr(), req.getHeader("User-Agent"))
        ));
    }

    @PatchMapping("/{accountNumber}/unblock")
    public ResponseEntity<Map<String, Object>> unblockAccount(
            @AuthenticationPrincipal UUID userId,
            @PathVariable String accountNumber,
            HttpServletRequest req) {
        return ResponseEntity.ok(Map.of(
                "message", "Account unblocked successfully",
                "status", "Success",
                "account", accountService.unblockAccount(userId, accountNumber, req.getRemoteAddr(), req.getHeader("User-Agent"))
        ));
    }

    @PatchMapping("/{accountNumber}/close")
    public ResponseEntity<Map<String, Object>> closeAccount(
            @AuthenticationPrincipal UUID userId,
            @PathVariable String accountNumber,
            HttpServletRequest req) {
        return ResponseEntity.ok(Map.of(
                "message", "Account closed successfully",
                "status", "Success",
                "account", accountService.closeAccount(userId, accountNumber, req.getRemoteAddr(), req.getHeader("User-Agent"))
        ));
    }

    public record CreateAccountRequest(String accountType, String pin) {}
    public record UpdatePinRequest(String currentPin, String newPin) {}
}
