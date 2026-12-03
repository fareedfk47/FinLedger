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
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.function.Supplier;

@Service
public class TransactionService {

    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final LedgerEntryRepository ledgerRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;
    private final EmailService emailService;
    private final TransactionTemplate transactionTemplate;
    private final PasswordEncoder passwordEncoder;

    public TransactionService(AccountRepository accountRepository, TransactionRepository transactionRepository,
                              LedgerEntryRepository ledgerRepository, UserRepository userRepository,
                              AuditService auditService, EmailService emailService,
                              TransactionTemplate transactionTemplate, PasswordEncoder passwordEncoder) {
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.ledgerRepository = ledgerRepository;
        this.userRepository = userRepository;
        this.auditService = auditService;
        this.emailService = emailService;
        this.transactionTemplate = transactionTemplate;
        this.passwordEncoder = passwordEncoder;
    }

    public OperationResult deposit(UUID userId, String idempotencyKey, String accountNumber,
                                   BigDecimal amount, String description, String pin, String ip, String userAgent) {
        requireIdempotencyKey(idempotencyKey);
        if (isBlank(accountNumber)) throw new ApiException(400, "Account number is required");
        if (isBlank(pin)) throw new ApiException(400, "Account PIN is required");
        BigDecimal validAmount = validateAmount(amount);
        String cleanDesc = validateDescription(description);
        String requestHash = sha256("deposit|" + accountNumber + "|" + validAmount.toPlainString() + "|" + cleanDesc);

        return executeIdempotent(userId, idempotencyKey, requestHash, () -> {
            Account account = accountRepository.findByAccountNumberAndUserIdForUpdate(accountNumber, userId)
                    .orElseThrow(() -> new ApiException(404, "Account not found"));
            if (!"active".equals(account.getStatus())) throw new ApiException(400, "Account is not active");
            verifyAccountPin(account, pin);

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
        });
    }

    public OperationResult withdraw(UUID userId, String idempotencyKey, String accountNumber,
                                    BigDecimal amount, String description, String pin, String ip, String userAgent) {
        requireIdempotencyKey(idempotencyKey);
        if (isBlank(accountNumber)) throw new ApiException(400, "Account number is required");
        if (isBlank(pin)) throw new ApiException(400, "Account PIN is required");
        BigDecimal validAmount = validateAmount(amount);
        String cleanDesc = validateDescription(description);
        String requestHash = sha256("withdraw|" + accountNumber + "|" + validAmount.toPlainString() + "|" + cleanDesc);

        return executeIdempotent(userId, idempotencyKey, requestHash, () -> {
            Account account = accountRepository.findByAccountNumberAndUserIdForUpdate(accountNumber, userId)
                    .orElseThrow(() -> new ApiException(404, "Account not found"));
            if (!"active".equals(account.getStatus())) throw new ApiException(400, "Account is not active");
            verifyAccountPin(account, pin);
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
        });
    }

    public OperationResult transfer(UUID userId, String idempotencyKey, String fromAccountNumber,
                                    String toAccountNumber, BigDecimal amount, String description,
                                    String pin, String ip, String userAgent) {
        requireIdempotencyKey(idempotencyKey);
        if (isBlank(fromAccountNumber)) throw new ApiException(400, "Sender account number is required");
        if (isBlank(toAccountNumber)) throw new ApiException(400, "Receiver account number is required");
        if (fromAccountNumber.equals(toAccountNumber)) throw new ApiException(400, "Sender and receiver accounts must be different");
        if (isBlank(pin)) throw new ApiException(400, "Account PIN is required");

        BigDecimal validAmount = validateAmount(amount);
        String cleanDesc = validateDescription(description);
        String requestHash = sha256("transfer|" + fromAccountNumber + "|" + toAccountNumber + "|" + validAmount.toPlainString() + "|" + cleanDesc);

        return executeIdempotent(userId, idempotencyKey, requestHash, () -> {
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
            verifyAccountPin(fromAccount, pin);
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
        });
    }

    private OperationResult executeIdempotent(UUID userId, String key, String hash, Supplier<OperationResult> action) {
        Transaction existing = checkIdempotency(userId, key, hash);
        if (existing != null) return alreadyProcessed(userId, existing);
        try {
            return transactionTemplate.execute(status -> action.get());
        } catch (DataIntegrityViolationException ex) {
            Transaction raced = transactionRepository.findByUserIdAndIdempotencyKey(userId, key).orElseThrow(() -> ex);
            if (!raced.getRequestHash().equals(hash)) {
                throw new ApiException(409, "Idempotency key already used for a different request");
            }
            return alreadyProcessed(userId, raced);
        }
    }

    public Map<String, Object> getMyTransactions(UUID userId, int page, int limit, String accountNumber) {
        validatePagination(page, limit);
        List<UUID> accountIds = resolveAccountIds(userId, accountNumber);
        if (accountIds.isEmpty()) {
            return Map.of(
                    "message", "Transactions fetched successfully",
                    "status", "Success",
                    "pagination", buildPagination(page, limit, 0, "totalTransactions"),
                    "transactions", List.of()
            );
        }

        Page<Transaction> result = transactionRepository.findUserTransactions(accountIds, PageRequest.of(page - 1, limit));
        List<Transaction> txns = result.getContent();

        Set<UUID> refAccountIds = new HashSet<>();
        for (Transaction t : txns) {
            if (t.getAccountId() != null) refAccountIds.add(t.getAccountId());
            if (t.getFromAccountId() != null) refAccountIds.add(t.getFromAccountId());
            if (t.getToAccountId() != null) refAccountIds.add(t.getToAccountId());
        }
        Map<UUID, Account> accountsById = loadAccountsById(refAccountIds);
        Map<UUID, User> usersById = loadUsersByAccounts(accountsById);

        return Map.of(
                "message", "Transactions fetched successfully",
                "status", "Success",
                "pagination", buildPagination(page, limit, result.getTotalElements(), "totalTransactions"),
                "transactions", txns.stream().map(t -> toTransactionMap(t, userId, accountsById, usersById)).toList()
        );
    }

    public Map<String, Object> getMyLedger(UUID userId, int page, int limit, String accountNumber) {
        validatePagination(page, limit);
        List<UUID> accountIds = resolveAccountIds(userId, accountNumber);
        if (accountIds.isEmpty()) {
            return Map.of(
                    "message", "Ledger fetched successfully",
                    "status", "Success",
                    "pagination", buildPagination(page, limit, 0, "totalEntries"),
                    "ledger", List.of()
            );
        }

        Page<LedgerEntry> result = ledgerRepository.findByAccountIdInOrderByCreatedAtDescIdDesc(accountIds, PageRequest.of(page - 1, limit));
        List<LedgerEntry> entries = result.getContent();

        Set<UUID> txnIds = new HashSet<>();
        Set<UUID> refAccountIds = new HashSet<>();
        for (LedgerEntry l : entries) {
            txnIds.add(l.getTransactionId());
            refAccountIds.add(l.getAccountId());
        }
        Map<UUID, Transaction> txnsById = new HashMap<>();
        if (!txnIds.isEmpty()) {
            transactionRepository.findAllById(txnIds).forEach(t -> {
                txnsById.put(t.getId(), t);
                if (t.getFromAccountId() != null) refAccountIds.add(t.getFromAccountId());
                if (t.getToAccountId() != null) refAccountIds.add(t.getToAccountId());
            });
        }
        Map<UUID, Account> accountsById = loadAccountsById(refAccountIds);
        Map<UUID, User> usersById = loadUsersByAccounts(accountsById);

        return Map.of(
                "message", "Ledger fetched successfully",
                "status", "Success",
                "pagination", buildPagination(page, limit, result.getTotalElements(), "totalEntries"),
                "ledger", entries.stream().map(l -> toLedgerMap(l, userId, txnsById, accountsById, usersById)).toList()
        );
    }

    private List<UUID> resolveAccountIds(UUID userId, String accountNumber) {
        if (!isBlank(accountNumber)) {
            Account account = accountRepository.findByAccountNumberAndUserId(accountNumber.trim(), userId)
                    .orElseThrow(() -> new ApiException(404, "Account not found"));
            return List.of(account.getId());
        }
        return accountRepository.findByUserId(userId).stream().map(Account::getId).toList();
    }

    private Map<UUID, Account> loadAccountsById(Set<UUID> accountIds) {
        Map<UUID, Account> map = new HashMap<>();
        if (!accountIds.isEmpty()) {
            accountRepository.findAllById(accountIds).forEach(a -> map.put(a.getId(), a));
        }
        return map;
    }

    private Map<UUID, User> loadUsersByAccounts(Map<UUID, Account> accountsById) {
        Set<UUID> userIds = new HashSet<>();
        accountsById.values().forEach(a -> userIds.add(a.getUserId()));
        Map<UUID, User> map = new HashMap<>();
        if (!userIds.isEmpty()) {
            userRepository.findAllById(userIds).forEach(u -> map.put(u.getId(), u));
        }
        return map;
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

    private void verifyAccountPin(Account account, String rawPin) {
        if (account.getPinHash() == null) {
            throw new ApiException(400, "Please set an account PIN before making transactions");
        }
        if (isBlank(rawPin) || !passwordEncoder.matches(rawPin.trim(), account.getPinHash())) {
            throw new ApiException(403, "Invalid account PIN");
        }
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
        return toTransactionMap(t, t.getUserId(), Map.of(), Map.of());
    }

    private Map<String, Object> toTransactionMap(Transaction t, UUID viewerId,
                                                 Map<UUID, Account> accountsById,
                                                 Map<UUID, User> usersById) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("_id", t.getId().toString());
        m.put("id", t.getId().toString());
        m.put("user", t.getUserId().toString());
        m.put("account", t.getAccountId() != null ? t.getAccountId().toString() : null);
        m.put("fromAccount", t.getFromAccountId() != null ? t.getFromAccountId().toString() : null);
        m.put("toAccount", t.getToAccountId() != null ? t.getToAccountId().toString() : null);
        putAccountRef(m, "", t.getAccountId(), viewerId, accountsById, null);
        putAccountRef(m, "from", t.getFromAccountId(), viewerId, accountsById, usersById);
        putAccountRef(m, "to", t.getToAccountId(), viewerId, accountsById, usersById);
        boolean incoming = "transfer".equals(t.getType()) && !t.getUserId().equals(viewerId);
        m.put("type", t.getType());
        m.put("incoming", incoming);
        m.put("amount", t.getAmount());
        m.put("balanceAfter", incoming ? null : t.getBalanceAfter());
        m.put("description", t.getDescription());
        m.put("status", t.getStatus());
        m.put("createdAt", t.getCreatedAt());
        m.put("updatedAt", t.getUpdatedAt());
        return m;
    }

    private Map<String, Object> toLedgerMap(LedgerEntry l, UUID viewerId,
                                            Map<UUID, Transaction> txnsById,
                                            Map<UUID, Account> accountsById,
                                            Map<UUID, User> usersById) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("_id", l.getId().toString());
        m.put("id", l.getId().toString());
        m.put("account", l.getAccountId().toString());
        putAccountRef(m, "", l.getAccountId(), viewerId, accountsById, null);
        m.put("transaction", l.getTransactionId().toString());
        Transaction tx = txnsById.get(l.getTransactionId());
        if (tx != null) {
            m.put("transactionType", tx.getType());
            putAccountRef(m, "from", tx.getFromAccountId(), viewerId, accountsById, usersById);
            putAccountRef(m, "to", tx.getToAccountId(), viewerId, accountsById, usersById);
        }
        m.put("type", l.getType());
        m.put("amount", l.getAmount());
        m.put("balanceAfter", l.getBalanceAfter());
        m.put("description", l.getDescription());
        m.put("createdAt", l.getCreatedAt());
        return m;
    }

    private void putAccountRef(Map<String, Object> m, String prefix, UUID accountId, UUID viewerId,
                               Map<UUID, Account> accountsById, Map<UUID, User> usersById) {
        if (accountId == null) return;
        Account acc = accountsById.get(accountId);
        if (acc == null) return;
        String num = acc.getAccountNumber();
        String visibleNum = acc.getUserId().equals(viewerId)
                ? num
                : "•••• " + (num.length() >= 4 ? num.substring(num.length() - 4) : num);
        String numKey = prefix.isEmpty() ? "accountNumber" : prefix + "AccountNumber";
        String typeKey = prefix.isEmpty() ? "accountType" : prefix + "AccountType";
        m.put(numKey, visibleNum);
        m.put(typeKey, acc.getAccountType());
        if (usersById != null && !prefix.isEmpty()) {
            User owner = usersById.get(acc.getUserId());
            if (owner != null) {
                m.put(prefix + "OwnerName", owner.getName());
            }
        }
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
