package com.finledger.service;

import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.Locale;
import java.util.Map;

@Service
public class EmailService {

    private static final Locale IN_LOCALE = Locale.of("en", "IN");
    private static final DateTimeFormatter IST_FORMATTER =
            DateTimeFormatter.ofPattern("d/M/yyyy, h:mm:ss a").withZone(ZoneId.of("Asia/Kolkata"));

    private final RestClient restClient = RestClient.create();

    @Autowired(required = false)
    private JavaMailSender mailSender;

    @Value("${email.user:}")
    private String emailUser;

    @Value("${email.client-id:}")
    private String clientId;

    @Value("${email.client-secret:}")
    private String clientSecret;

    @Value("${email.refresh-token:}")
    private String refreshToken;

    @Value("${spring.mail.password:}")
    private String smtpPassword;

    @Async
    public void sendRegistrationEmail(String toEmail, String name) {
        String subject = "Welcome to FinLedger";
        String html = """
                <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
                  <div style="background:#0037b0;padding:24px;text-align:center;"><h1 style="margin:0;color:#fff;">FinLedger</h1></div>
                  <div style="padding:30px;">
                    <h2 style="margin:0 0 16px;">Welcome, %s!</h2>
                    <p>Your FinLedger account has been successfully created.</p>
                    <p>You can now log in and manage your savings, current accounts, deposits, and transfers.</p>
                  </div>
                </div>""".formatted(escape(name));
        String text = "Hello " + name + ",\n\nWelcome to FinLedger. Your account has been created.\n\nRegards,\nFinLedger Team";
        sendEmail(toEmail, subject, text, html);
    }

    @Async
    public void sendTransactionEmail(String toEmail, String type, BigDecimal amount, String accountNumber,
                                     BigDecimal balanceAfter, String description, Instant date) {
        String typeLabel = switch (String.valueOf(type).toLowerCase()) {
            case "deposit" -> "Deposit (Credit)";
            case "withdraw" -> "Withdrawal (Debit)";
            case "transfer" -> "Transfer";
            default -> "Transaction";
        };
        String amountStr = formatInr(amount);
        String balanceStr = balanceAfter != null ? formatInr(balanceAfter) : "N/A";
        String maskedAcc = accountNumber != null && accountNumber.length() >= 4
                ? "•••• " + accountNumber.substring(accountNumber.length() - 4)
                : "N/A";
        String desc = description != null && !description.isBlank() ? description : "N/A";
        String dateStr = IST_FORMATTER.format(date != null ? date : Instant.now());

        String subject = "FinLedger Alert: " + typeLabel + " of " + amountStr;
        String text = String.format(
                "Type: %s\nAmount: %s\nAccount: %s\nAvailable Balance: %s\nDescription: %s\nDate: %s",
                typeLabel, amountStr, maskedAcc, balanceStr, desc, dateStr);
        String html = """
                <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
                  <div style="background:#0037b0;padding:24px;text-align:center;"><h1 style="margin:0;color:#fff;">FinLedger</h1></div>
                  <div style="padding:30px;">
                    <h2 style="margin:0 0 16px;">Transaction Successful</h2>
                    <table width="100%%" style="border-collapse:collapse;border:1px solid #e5e7eb;">
                      <tr><td style="padding:10px;border-bottom:1px solid #eee;">Type</td><td style="padding:10px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;">%s</td></tr>
                      <tr><td style="padding:10px;border-bottom:1px solid #eee;">Amount</td><td style="padding:10px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;color:#0037b0;">%s</td></tr>
                      <tr><td style="padding:10px;border-bottom:1px solid #eee;">Account</td><td style="padding:10px;border-bottom:1px solid #eee;text-align:right;">%s</td></tr>
                      <tr><td style="padding:10px;border-bottom:1px solid #eee;">Available Balance</td><td style="padding:10px;border-bottom:1px solid #eee;text-align:right;font-weight:bold;">%s</td></tr>
                      <tr><td style="padding:10px;border-bottom:1px solid #eee;">Description</td><td style="padding:10px;border-bottom:1px solid #eee;text-align:right;">%s</td></tr>
                      <tr><td style="padding:10px;">Date &amp; Time</td><td style="padding:10px;text-align:right;">%s</td></tr>
                    </table>
                  </div>
                </div>""".formatted(typeLabel, amountStr, maskedAcc, balanceStr, escape(desc), dateStr);

        sendEmail(toEmail, subject, text, html);
    }

    private void sendEmail(String to, String subject, String text, String html) {
        try {
            String from = !emailUser.isBlank() ? "\"FinLedger\" <" + emailUser + ">" : "\"FinLedger\" <no-reply@finledger.com>";
            if (!clientId.isBlank() && !refreshToken.isBlank()) {
                sendViaGmailApi(to, from, subject, text, html);
                return;
            }
            if (mailSender != null && !smtpPassword.isBlank()) {
                MimeMessage msg = mailSender.createMimeMessage();
                MimeMessageHelper helper = new MimeMessageHelper(msg, true, "UTF-8");
                helper.setFrom(from);
                helper.setTo(to);
                helper.setSubject(subject);
                helper.setText(text, html);
                mailSender.send(msg);
            }
        } catch (Exception ex) {
            System.err.println("Email service error (non-fatal): " + ex.getMessage());
        }
    }

    @SuppressWarnings("unchecked")
    private void sendViaGmailApi(String to, String from, String subject, String text, String html) {
        var form = new LinkedMultiValueMap<String, String>();
        form.add("client_id", clientId);
        form.add("client_secret", clientSecret);
        form.add("refresh_token", refreshToken);
        form.add("grant_type", "refresh_token");

        Map<String, Object> tokenRes = restClient.post()
                .uri("https://oauth2.googleapis.com/token")
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .body(Map.class);

        if (tokenRes == null || tokenRes.get("access_token") == null) {
            throw new IllegalStateException("Failed to refresh Google access token");
        }

        String boundary = "b_" + System.currentTimeMillis();
        String encodedSubject = "=?UTF-8?B?" + Base64.getEncoder().encodeToString(subject.getBytes(StandardCharsets.UTF_8)) + "?=";
        String mime = String.join("\r\n",
                "From: " + from,
                "To: " + to,
                "Subject: " + encodedSubject,
                "MIME-Version: 1.0",
                "Content-Type: multipart/alternative; boundary=" + boundary,
                "",
                "--" + boundary,
                "Content-Type: text/plain; charset=UTF-8",
                "",
                text,
                "",
                "--" + boundary,
                "Content-Type: text/html; charset=UTF-8",
                "",
                html,
                "",
                "--" + boundary + "--");

        String raw = Base64.getUrlEncoder().withoutPadding().encodeToString(mime.getBytes(StandardCharsets.UTF_8));
        restClient.post()
                .uri("https://gmail.googleapis.com/gmail/v1/users/me/messages/send")
                .header("Authorization", "Bearer " + tokenRes.get("access_token"))
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("raw", raw))
                .retrieve()
                .toBodilessEntity();
    }

    private String formatInr(BigDecimal amount) {
        return NumberFormat.getCurrencyInstance(IN_LOCALE).format(amount != null ? amount : BigDecimal.ZERO);
    }

    private String escape(String s) {
        return s == null ? "" : s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }
}
