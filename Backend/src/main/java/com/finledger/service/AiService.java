package com.finledger.service;

import com.finledger.entity.Account;
import com.finledger.entity.Transaction;
import com.finledger.entity.User;
import com.finledger.exception.ApiException;
import com.finledger.repository.AccountRepository;
import com.finledger.repository.TransactionRepository;
import com.finledger.repository.UserRepository;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

@Service
public class AiService {

    private static final DateTimeFormatter IST_FORMATTER =
            DateTimeFormatter.ofPattern("dd MMM yyyy, h:mm a").withZone(ZoneId.of("Asia/Kolkata"));

    private final ChatClient chatClient;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final UserRepository userRepository;

    @Value("${spring.ai.openai.api-key:not-configured}")
    private String apiKey;

    public AiService(ChatClient.Builder chatClientBuilder,
                     AccountRepository accountRepository,
                     TransactionRepository transactionRepository,
                     UserRepository userRepository) {
        this.chatClient = chatClientBuilder.build();
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.userRepository = userRepository;
    }

    public String getInsights(UUID userId, String question) {
        if (apiKey == null || apiKey.isBlank() || "not-configured".equals(apiKey)) {
            throw new ApiException(503, "AI insights require GROQ_API_KEY in environment configuration");
        }
        if (question != null && question.trim().length() > 500) {
            throw new ApiException(400, "Question cannot exceed 500 characters");
        }

        User user = userRepository.findById(userId).orElse(null);
        List<Account> accounts = accountRepository.findByUserId(userId);
        if (accounts.isEmpty()) {
            String name = user != null ? user.getName() : "there";
            return "Hi " + name + ", you do not have any bank accounts yet.\n• Open a Savings or Current account from Linked Accounts above to start tracking your balance and transactions.";
        }

        List<UUID> accountIds = accounts.stream().map(Account::getId).toList();
        List<Transaction> recentTxns = transactionRepository
                .findUserTransactions(accountIds, PageRequest.of(0, 15))
                .getContent();

        String context = buildFinancialContext(userId, user, accounts, recentTxns);
        String userPrompt = (question == null || question.isBlank())
                ? "Provide a concise 3-4 bullet summary of my current financial health, cashflow, and one practical saving tip."
                : question.trim();

        try {
            String answer = chatClient.prompt()
                    .system("""
                            You are FinLedger AI, a concise personal banking assistant.
                            Use only the verified INR (₹) account and transaction data provided below.
                            Never invent numbers or transactions. Keep answers clear, brief, and helpful.
                            Write in clean plain text using "•" for bullets. Do not use Markdown symbols like "**" or "#".
                            """)
                    .user("Account & Transaction Data:\n" + context + "\n\nUser Question: " + userPrompt)
                    .call()
                    .content();
            if (answer == null || answer.isBlank()) {
                throw new ApiException(502, "AI could not generate a response. Please try again.");
            }
            return answer;
        } catch (ApiException ex) {
            throw ex;
        } catch (Exception ex) {
            Throwable root = ex;
            while (root.getCause() != null) {
                root = root.getCause();
            }
            String detail = root.getMessage() != null ? root.getMessage() : "";
            System.err.println("AI service error root cause: " + detail);
            if (detail.contains("429") || detail.toLowerCase().contains("quota") || detail.toLowerCase().contains("rate")) {
                throw new ApiException(429, "AI rate limit reached. Please wait a minute and try again.");
            }
            throw new ApiException(502, "AI service is currently unavailable. Please try again shortly.");
        }
    }

    private String buildFinancialContext(UUID userId, User user, List<Account> accounts, List<Transaction> txns) {
        StringBuilder sb = new StringBuilder();
        sb.append("User: ").append(user != null ? user.getName() : "Client").append("\n");

        BigDecimal total = accounts.stream().map(Account::getBalance).reduce(BigDecimal.ZERO, BigDecimal::add);
        sb.append("Total Balance: ₹").append(total).append("\nAccounts:\n");
        for (Account a : accounts) {
            String num = a.getAccountNumber();
            String masked = num.length() >= 4 ? "•••• " + num.substring(num.length() - 4) : num;
            sb.append("- ").append(a.getAccountType()).append(" (").append(masked).append("): ₹")
                    .append(a.getBalance()).append(" [").append(a.getStatus()).append("]\n");
        }

        sb.append("Recent Transactions (IST, up to 15):\n");
        if (txns.isEmpty()) {
            sb.append("- No transactions yet\n");
        } else {
            for (Transaction t : txns) {
                String txLabel = "transfer".equals(t.getType()) && !t.getUserId().equals(userId)
                        ? "transfer (received)"
                        : t.getType();
                sb.append("- ").append(txLabel).append(" | ₹").append(t.getAmount())
                        .append(" | ").append(t.getDescription() != null && !t.getDescription().isBlank() ? t.getDescription() : "No memo")
                        .append(" | ").append(IST_FORMATTER.format(t.getCreatedAt())).append("\n");
            }
        }
        return sb.toString();
    }
}
