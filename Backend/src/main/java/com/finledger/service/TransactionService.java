package com.finledger.service;

import com.finledger.entity.Account;
import com.finledger.entity.LedgerEntry;
import com.finledger.entity.Transaction;
import com.finledger.entity.User;
import com.finledger.exception.ApiException;
import com.finledger.repository.AccountRepository;
import com.finledger.repository.LedgerEntryRepository;
import com.finledger.repository.TransactionRepository;
import com.finledger.repository.UserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

@Service
public class TransactionService {

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final LedgerEntryRepository ledgerRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;
    private final EmailService emailService;

    public TransactionService(AccountRepository accountRepository, TransactionRepository transactionRepository,
                              LedgerEntryRepository ledgerRepository, UserRepository userRepository,
                              AuditService auditService, EmailService emailService) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.ledgerRepository = ledgerRepository;
        this.userRepository = userRepository;
        this.auditService = auditService;
        this.emailService = emailService;
    }

    @Transactional
    public OperationResult deposit(UUID userId, String idempotencyKey, String accountNumber,
                                   BigDecimal amount, String description, String ip, String userAgent) {
        requireIdempotencyKey(idempotencyKey);
        if (isBlank(accountNumber)) throw new ApiException(400, "Account number is required");
        BigDecimal validAmount = validateAmount(amount);
        String cleanDesc = validateDescription(description);
        String requestHash = sha256("deposit|" + accountNumber + "|" + validAmount.toPlainString() + "|" + cleanDesc);

        Transaction existing = checkIdempotency(userId, idempotencyKey, requestHash);
        if (existing != null) return alreadyProcessed(userId, existing);

        Account account = accountRepository.findByAccountNumberAndUserIdForUpdate(accountNumber, userId)
                .orElseThrow(() -> new ApiException(404, "Account not found"));
        if (!"active".equals(account.getStatus())) throw new ApiException(400, "Account is not active");

        account.setBalance(account.getBalance().add(validAmount));
        accountRepository.save(account);

        Transaction tx = saveTransaction(userId, account.getId(), null, null, "deposit",
                validAmount, account.getBalance(), cleanDesc, idempotencyKey, requestHash);
        saveLedger(account.getId(), tx.getId(), "credit", validAmount, account.getBalance(), cleanDesc);
        auditService.createAuditLog(userId, "DEPOSIT", "transaction", tx.getId(),
                "Deposit of " + validAmount.stripTrailingZeros().toPlainString() + " completed", null, ip, userAgent);

        User user = userRepository.findById(userId).orElse(null);
        if (user != null) {
            emailService.sendTransactionEmail(user.getEmail(), "deposit", validAmount,
                    accountNumber, tx.getBalanceAfter(), cleanDesc, tx.getCreatedAt());
        }
        return new OperationResult(201, "Deposit successful", user, toTransactionMap(tx));
    }

    @Transactional
    public OperationResult withdraw(UUID userId, String idempotencyKey, String accountNumber,
                                    BigDecimal amount, String description, String ip, String userAgent) {
        requireIdempotencyKey(idempotencyKey);
        if (isBlank(accountNumber)) throw new ApiException(400, "Account number is required");
        BigDecimal validAmount = validateAmount(amount);
        String cleanDesc = validateDescription(description);
        String requestHash = sha256("withdraw|" + accountNumber + "|" + validAmount.toPlainString() + "|" + cleanDesc);

        Transaction existing = checkIdempotency(userId, idempotencyKey, requestHash);
        if (existing != null) return alreadyProcessed(userId, existing);

        Account account = accountRepository.findByAccountNumberAndUserIdForUpdate(accountNumber, userId)
                .orElseThrow(() -> new ApiException(404, "Account not found"));
        if (!"active".equals(account.getStatus())) throw new ApiException(400, "Account is not active");
        if (account.getBalance().compareTo(validAmount) < 0) throw new ApiException(400, "Insufficient balance");

        account.setBalance(account.getBalance().subtract(validAmount));
        accountRepository.save(account);

        Transaction tx = saveTransaction(userId, account.getId(), null, null, "withdraw",
                validAmount, account.getBalance(), cleanDesc, idempotencyKey, requestHash);
        saveLedger(account.getId(), tx.getId(), "debit", validAmount, account.getBalance(), cleanDesc);
        auditService.createAuditLog(userId, "WITHDRAW", "transaction", tx.getId(),
                "Withdrawal of " + validAmount.stripTrailingZeros().toPlainString() + " completed", null, ip, userAgent);

        User user = userRepository.findById(userId).orElse(null);
        if (user != null) {
            emailService.sendTransactionEmail(user.getEmail(), "withdraw", validAmount,
                    accountNumber, tx.getBalanceAfter(), cleanDesc, tx.getCreatedAt());
        }
        return new OperationResult(201, "Withdrawal successful", user, toTransactionMap(tx));
    }

    @Transactional
    public OperationResult transfer(UUID userId, String idempotencyKey, String fromAccountNumber,
                                    String toAccountNumber, BigDecimal amount, String description,
                                    String ip, String userAgent) {
        requireIdempotencyKey(idempotencyKey);
        if (isBlank(fromAccountNumber)) throw new ApiException(400, "Sender account number is required");
        if (isBlank(toAccountNumber)) throw new ApiException(400, "Receiver account number is required");
        if (fromAccountNumber.equals(toAccountNumber)) throw new ApiException(400, "Sender and receiver accounts must be different");

        BigDecimal validAmount = validateAmount(amount);
        String cleanDesc = validateDescription(description);
        String requestHash = sha256("transfer|" + fromAccountNumber + "|" + toAccountNumber + "|" + validAmount.toPlainString() + "|" + cleanDesc);

        Transaction existing = checkIdempotency(userId, idempotencyKey, requestHash);
        if (existing != null) return alreadyProcessed(userId, existing);

        // Lock both rows in deterministic order to avoid database deadlocks
        String first = fromAccountNumber.compareTo(toAccountNumber) <= 0 ? fromAccountNumber : toAccountNumber;
        String second = first.equals(fromAccountNumber) ? toAccountNumber : fromAccountNumber;
        Account lockedFirst = accountRepository.findByAccountNumberForUpdate(first).orElse(null);
        Account lockedSecond = accountRepository.findByAccountNumberForUpdate(second).orElse(null);

        Account fromAccount = first.equals(fromAccountNumber) ? lockedFirst : lockedSecond;
        Account toAccount = first.equals(fromAccountNumber) ? lockedSecond : lockedFirst;

        if (fromAccount == null || !fromAccount.getUserId().equals(userId)) {
            throw new ApiException(404, "Sender account not found");
        }
        if (!"active".equals(fromAccount.getStatus())) throw new ApiException(400, "Sender account is not active");
        if (toAccount == null) throw new ApiException(404, "Receiver account not found");
        if (!"active".equals(toAccount.getStatus())) throw new ApiException(400, "Receiver account is not active");
        if (!fromAccount.getCurrency().equals(toAccount.getCurrency())) throw new ApiException(400, "Currency mismatch between accounts");
        if (fromAccount.getBalance().compareTo(validAmount) < 0) throw new ApiException(400, "Insufficient balance");

        fromAccount.setBalance(fromAccount.getBalance().subtract(validAmount));
        toAccount.setBalance(toAccount.getBalance().add(validAmount));
        accountRepository.save(fromAccount);
        accountRepository.save(toAccount);

        Transaction tx = saveTransaction(userId, fromAccount.getId(), fromAccount.getId(), toAccount.getId(),
                "transfer", validAmount, fromAccount.getBalance(), cleanDesc, idempotencyKey, requestHash);
        saveLedger(fromAccount.getId(), tx.getId(), "debit", validAmount, fromAccount.getBalance(), cleanDesc);
        saveLedger(toAccount.getId(), tx.getId(), "credit", validAmount, toAccount.getBalance(), cleanDesc);
        auditService.createAuditLog(userId, "TRANSFER", "transaction", tx.getId(),
                "Transfer of " + validAmount.stripTrailingZeros().toPlainString() + " completed", null, ip, userAgent);

        User user = userRepository.findById(userId).orElse(null);
        if (user != null) {
            String mailDesc = cleanDesc.isEmpty() ? "Transfer to " + toAccountNumber : cleanDesc;
            emailService.sendTransactionEmail(user.getEmail(), "transfer", validAmount,
                    fromAccountNumber, tx.getBalanceAfter(), mailDesc, tx.getCreatedAt());
        }
        return new OperationResult(201, "Transfer successful", user, toTransactionMap(tx));
    }

    public Map<String, Object> getMyTransactions(UUID userId, int page, int limit) {
        validatePagination(page, limit);
        List<UUID> accountIds = accountRepository.findByUserId(userId).stream().map(Account::getId).toList();
        if (accountIds.isEmpty()) {
            return Map.of(
                    "message", "Transactions fetched successfully",
                    "status", "Success",
                    "pagination", buildPagination(page, limit, 0, "totalTransactions"),
                    "transactions", List.of()
            );
        }

        Page<Transaction> result = transactionRepository.findUserTransactions(userId, accountIds, PageRequest.of(page - 1, limit));
        return Map.of(
                "message", "Transactions fetched successfully",
                "status", "Success",
                "pagination", buildPagination(page, limit, result.getTotalElements(), "totalTransactions"),
                "transactions", result.getContent().stream().map(this::toTransactionMap).toList()
        );
    }

    public Map<String, Object> getMyLedger(UUID userId, int page, int limit) {
        validatePagination(page, limit);
        List<UUID> accountIds = accountRepository.findByUserId(userId).stream().map(Account::getId).toList();
        if (accountIds.isEmpty()) {
            return Map.of(
                    "message", "Ledger fetched successfully",
                    "status", "Success",
                    "pagination", buildPagination(page, limit, 0, "totalEntries"),
                    "ledger", List.of()
            );
        }

        Page<LedgerEntry> result = ledgerRepository.findByAccountIdInOrderByCreatedAtDescIdDesc(accountIds, PageRequest.of(page - 1, limit));
        return Map.of(
                "message", "Ledger fetched successfully",
                "status", "Success",
                "pagination", buildPagination(page, limit, result.getTotalElements(), "totalEntries"),
                "ledger", result.getContent().stream().map(this::toLedgerMap).toList()
        );
    }

    private Transaction saveTransaction(UUID userId, UUID accountId, UUID fromId, UUID toId,
                                        String type, BigDecimal amount, BigDecimal balanceAfter,
                                        String description, String key, String hash) {
        Transaction tx = new Transaction();
        tx.setUserId(userId);
        tx.setAccountId(accountId);
        tx.setFromAccountId(fromId);
        tx.setToAccountId(toId);
        tx.setType(type);
        tx.setAmount(amount);
        tx.setBalanceAfter(balanceAfter);
        tx.setDescription(description);
        tx.setIdempotencyKey(key);
        tx.setRequestHash(hash);
        tx.setStatus("completed");
        return transactionRepository.save(tx);
    }

    private void saveLedger(UUID accountId, UUID txId, String type, BigDecimal amount,
                            BigDecimal balanceAfter, String description) {
        LedgerEntry entry = new LedgerEntry();
        entry.setAccountId(accountId);
        entry.setTransactionId(txId);
        entry.setType(type);
        entry.setAmount(amount);
        entry.setBalanceAfter(balanceAfter);
        entry.setDescription(description);
        ledgerRepository.save(entry);
    }

    private Transaction checkIdempotency(UUID userId, String key, String hash) {
        Optional<Transaction> existing = transactionRepository.findByUserIdAndIdempotencyKey(userId, key);
        if (existing.isPresent()) {
            if (!existing.get().getRequestHash().equals(hash)) {
                throw new ApiException(409, "Idempotency key already used for a different request");
            }
            return existing.get();
        }
        return null;
    }

    private OperationResult alreadyProcessed(UUID userId, Transaction existing) {
        User user = userRepository.findById(userId).orElse(null);
        return new OperationResult(200, "Transaction already processed", user, toTransactionMap(existing));
    }

    private void requireIdempotencyKey(String key) {
        if (isBlank(key)) throw new ApiException(400, "Idempotency-Key header is required");
    }

    private BigDecimal validateAmount(BigDecimal amount) {
        if (amount == null) throw new ApiException(400, "Amount is required");
        if (amount.compareTo(BigDecimal.ZERO) <= 0) throw new ApiException(400, "Amount must be greater than 0");
        if (amount.stripTrailingZeros().scale() > 2) throw new ApiException(400, "Amount can have at most 2 decimal places");
        return amount.setScale(2);
    }

    private String validateDescription(String description) {
        if (description == null) return "";
        String trimmed = description.trim();
        if (trimmed.length() > 200) throw new ApiException(400, "Description cannot exceed 200 characters");
        return trimmed;
    }

    private void validatePagination(int page, int limit) {
        if (page < 1) throw new ApiException(400, "Page must be a positive integer");
        if (limit < 1 || limit > 10) throw new ApiException(400, "Limit must be between 1 and 10");
    }

    private Map<String, Object> buildPagination(int page, int limit, long total, String totalKey) {
        long totalPages = (long) Math.ceil((double) total / limit);
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("page", page);
        map.put("limit", limit);
        map.put(totalKey, total);
        map.put("totalPages", totalPages);
        map.put("hasNextPage", page < totalPages);
        map.put("hasPreviousPage", page > 1 && total > 0);
        return map;
    }

    private Map<String, Object> toTransactionMap(Transaction t) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("_id", t.getId().toString());
        m.put("id", t.getId().toString());
        m.put("user", t.getUserId().toString());
        m.put("account", t.getAccountId() != null ? t.getAccountId().toString() : null);
        m.put("fromAccount", t.getFromAccountId() != null ? t.getFromAccountId().toString() : null);
        m.put("toAccount", t.getToAccountId() != null ? t.getToAccountId().toString() : null);
        m.put("type", t.getType());
        m.put("amount", t.getAmount());
        m.put("balanceAfter", t.getBalanceAfter());
        m.put("description", t.getDescription());
        m.put("status", t.getStatus());
        m.put("createdAt", t.getCreatedAt());
        m.put("updatedAt", t.getUpdatedAt());
        return m;
    }

    private Map<String, Object> toLedgerMap(LedgerEntry l) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("_id", l.getId().toString());
        m.put("id", l.getId().toString());
        m.put("account", l.getAccountId().toString());
        m.put("transaction", l.getTransactionId().toString());
        m.put("type", l.getType());
        m.put("amount", l.getAmount());
        m.put("balanceAfter", l.getBalanceAfter());
        m.put("description", l.getDescription());
        m.put("createdAt", l.getCreatedAt());
        return m;
    }

    private String sha256(String input) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to hash request", e);
        }
    }

    private static boolean isBlank(String val) {
        return val == null || val.trim().isEmpty();
    }

    public record OperationResult(int statusCode, String message, User user, Map<String, Object> transaction) {}
}
