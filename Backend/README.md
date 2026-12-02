# FinLedger Backend (Java / Spring Boot)

A production-style double-entry banking ledger and transaction REST API built with **Java 21, Spring Boot 3.3.5, Spring Security 6, PostgreSQL 16, Spring Data JPA, and Flyway**.

---

## Key Features

- **Authentication & Security:** JWT stored in HTTP-only cookies, BCrypt password hashing, 15-minute lockout after 5 failed login attempts, and stateless Spring Security filter chain.
- **Multi-Account Management:** Savings and Current accounts with auto-generated unique 12-digit account numbers and role-based block/unblock/close (`manager`, `admin`).
- **ACID Double-Entry Ledger:** Deposits, withdrawals, and atomic transfers with PostgreSQL pessimistic row locking (`SELECT ... FOR UPDATE`) in deterministic order to prevent deadlocks.
- **Idempotency Guarantee:** Required `Idempotency-Key` header + SHA-256 request hash checks prevent duplicate transaction execution on retries.
- **Immutable Audit Trail & Async Emails:** Append-only `audit_logs` and `@Async` Gmail REST API / SMTP transaction alerts.

---

## Tech Stack

- **Language & Framework:** Java 21 (LTS), Spring Boot 3.3.5 (Web, Data JPA, Security, Mail)
- **Database & Migrations:** PostgreSQL 16, Hibernate, Flyway (`V1__init_schema.sql`)
- **Auth:** JJWT (`0.12.6`), BCrypt, HTTP-only cookies

---

## API Endpoints

| Method | Endpoint | Description | Auth |
|---|---|---|---|
| `GET` | `/api/health` | Service health check | Public |
| `POST` | `/api/auth/register` | Register user & set cookie | Public |
| `POST` | `/api/auth/login` | Login & set cookie | Public |
| `POST` | `/api/auth/logout` | Clear auth cookie | User |
| `POST` | `/api/accounts` | Create Savings/Current account | User |
| `GET` | `/api/accounts` | List user accounts | User |
| `GET` | `/api/accounts/{accountNumber}` | Get account details | User |
| `PATCH` | `/api/accounts/{accountNumber}/block` | Block account | Manager/Admin |
| `PATCH` | `/api/accounts/{accountNumber}/unblock` | Unblock account | Manager/Admin |
| `PATCH` | `/api/accounts/{accountNumber}/close` | Close zero-balance account | Admin |
| `POST` | `/api/transactions/deposit` | Deposit funds (`Idempotency-Key`) | User |
| `POST` | `/api/transactions/withdraw` | Withdraw funds (`Idempotency-Key`) | User |
| `POST` | `/api/transactions/transfer` | Transfer funds (`Idempotency-Key`) | User |
| `GET` | `/api/transactions` | Paginated transaction history | User |
| `GET` | `/api/transactions/ledger` | Paginated double-entry ledger | User |
| `GET` | `/api/transactions/audit-logs` | Paginated security audit logs | User |

---

## Quick Start

1. **Start PostgreSQL:**
   ```bash
   cd Backend
   docker compose up -d
   ```
2. **Configure Environment:**  
   Copy `Backend/.env.example` to `Backend/.env` and fill in your `JWT_SECRETKEY` and email credentials.
3. **Run the Server:**
   ```bash
   mvn spring-boot:run
   ```
   The API will run on `http://localhost:8080`.

---

## Acknowledgments

* **AI Debugging & Development:** Built with pair programming and architectural assistance from **ChatGPT** and **Claude**.
