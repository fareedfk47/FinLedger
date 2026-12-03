package com.finledger.controller;

import com.finledger.service.AiService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/ai")
public class AiController {

    private final AiService aiService;

    public AiController(AiService aiService) {
        this.aiService = aiService;
    }

    @PostMapping("/insights")
    public ResponseEntity<Map<String, String>> getInsights(
            @AuthenticationPrincipal UUID userId,
            @RequestBody(required = false) InsightRequest body) {
        String question = body != null ? body.question() : null;
        String answer = aiService.getInsights(userId, question);
        return ResponseEntity.ok(Map.of(
                "status", "Success",
                "answer", answer
        ));
    }

    public record InsightRequest(String question) {}
}
