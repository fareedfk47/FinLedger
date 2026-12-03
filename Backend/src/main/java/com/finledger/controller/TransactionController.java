package com.finledger.controller;

import com.finledger.service.AuditService;
import com.finledger.service.TransactionService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/transactions")
public class TransactionController {

    private final TransactionService transactionService;
    private final AuditService auditService;

    public TransactionController(TransactionService transactionService, AuditService auditService) {
        this.transactionService = transactionService;
        this.auditService = auditService;
    }

    @PostMapping("/deposit")
    public ResponseEntity<Map<String, Object>> deposit(
            @AuthenticationPrincipal UUID userId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestBody DepositWithdrawRequest body,
            HttpServletRequest req) {
        var result = transactionService.deposit(userId, idempotencyKey, body.accountNumber(),
                body.amount(), body.description(), body.pin(), req.getRemoteAddr(), req.getHeader("User-Agent"));
        return buildResponse(result);
    }

    @PostMapping("/withdraw")
    public ResponseEntity<Map<String, Object>> withdraw(
            @AuthenticationPrincipal UUID userId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestBody DepositWithdrawRequest body,
            HttpServletRequest req) {
        var result = transactionService.withdraw(userId, idempotencyKey, body.accountNumber(),
                body.amount(), body.description(), body.pin(), req.getRemoteAddr(), req.getHeader("User-Agent"));
        return buildResponse(result);
    }

    @PostMapping("/transfer")
    public ResponseEntity<Map<String, Object>> transfer(
            @AuthenticationPrincipal UUID userId,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @RequestBody TransferRequest body,
            HttpServletRequest req) {
        var result = transactionService.transfer(userId, idempotencyKey, body.fromAccountNumber(),
                body.toAccountNumber(), body.amount(), body.description(), body.pin(),
                req.getRemoteAddr(), req.getHeader("User-Agent"));
        return buildResponse(result);
    }

    @GetMapping
    public ResponseEntity<Map<String, Object>> getMyTransactions(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int limit,
            @RequestParam(required = false) String accountNumber) {
        return ResponseEntity.ok(transactionService.getMyTransactions(userId, page, limit, accountNumber));
    }

    @GetMapping("/ledger")
    public ResponseEntity<Map<String, Object>> getMyLedger(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int limit,
            @RequestParam(required = false) String accountNumber) {
        return ResponseEntity.ok(transactionService.getMyLedger(userId, page, limit, accountNumber));
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<Map<String, Object>> getMyAuditLogs(
            @AuthenticationPrincipal UUID userId,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "10") int limit) {
        return ResponseEntity.ok(auditService.getMyAuditLogs(userId, page, limit));
    }

    private ResponseEntity<Map<String, Object>> buildResponse(TransactionService.OperationResult result) {
        return ResponseEntity.status(result.statusCode()).body(Map.of(
                "message", result.message(),
                "status", "Success",
                "user", Map.of(
                        "name", result.user() != null ? result.user().getName() : "",
                        "email", result.user() != null ? result.user().getEmail() : ""
                ),
                "transaction", result.transaction()
        ));
    }

    public record DepositWithdrawRequest(String accountNumber, BigDecimal amount, String description, String pin) {}
    public record TransferRequest(String fromAccountNumber, String toAccountNumber, BigDecimal amount, String description, String pin) {}
}
