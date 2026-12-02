package com.finledger.service;

import com.finledger.entity.AuditLog;
import com.finledger.exception.ApiException;
import com.finledger.repository.AuditLogRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Service
public class AuditService {

    private final AuditLogRepository auditLogRepository;

    public AuditService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    public void createAuditLog(UUID userId, String action, String resource, UUID resourceId,
                               String description, String email, String ipAddress, String userAgent) {
        AuditLog log = new AuditLog();
        log.setUserId(userId);
        log.setAction(action);
        log.setResource(resource);
        log.setResourceId(resourceId);
        log.setDescription(description);
        log.setEmail(email);
        log.setIpAddress(ipAddress);
        log.setUserAgent(userAgent);
        auditLogRepository.save(log);
    }

    public Map<String, Object> getMyAuditLogs(UUID userId, int page, int limit) {
        if (page < 1) {
            throw new ApiException(400, "Page must be a positive integer");
        }
        if (limit < 1 || limit > 10) {
            throw new ApiException(400, "Limit must be between 1 and 10");
        }

        Page<AuditLog> result = auditLogRepository.findByUserIdOrderByCreatedAtDescIdDesc(
                userId, PageRequest.of(page - 1, limit));
        long totalLogs = result.getTotalElements();
        long totalPages = result.getTotalPages();

        return Map.of(
                "message", "Audit logs fetched successfully",
                "status", "Success",
                "pagination", Map.of(
                        "page", page,
                        "limit", limit,
                        "totalLogs", totalLogs,
                        "totalPages", totalPages,
                        "hasNextPage", page < totalPages,
                        "hasPreviousPage", page > 1 && totalLogs > 0
                ),
                "auditLogs", result.getContent().stream().map(this::toMap).toList()
        );
    }

    private Map<String, Object> toMap(AuditLog e) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("_id", e.getId().toString());
        m.put("id", e.getId().toString());
        m.put("user", e.getUserId() != null ? e.getUserId().toString() : null);
        m.put("email", e.getEmail());
        m.put("action", e.getAction());
        m.put("resource", e.getResource());
        m.put("resourceId", e.getResourceId() != null ? e.getResourceId().toString() : null);
        m.put("description", e.getDescription());
        m.put("createdAt", e.getCreatedAt());
        return m;
    }
}
