package com.finledger.repository;

import com.finledger.entity.Transaction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.Optional;
import java.util.UUID;

public interface TransactionRepository extends JpaRepository<Transaction, UUID> {
    Optional<Transaction> findByUserIdAndIdempotencyKey(UUID userId, String idempotencyKey);

    @Query("""
            SELECT t FROM Transaction t
            WHERE t.userId = :userId
              AND (t.accountId IN :accountIds OR t.fromAccountId IN :accountIds OR t.toAccountId IN :accountIds)
            ORDER BY t.createdAt DESC, t.id DESC
            """)
    Page<Transaction> findUserTransactions(
            @Param("userId") UUID userId,
            @Param("accountIds") Collection<UUID> accountIds,
            Pageable pageable);
}
