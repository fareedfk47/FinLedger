# FinLedger — Full-Stack Banking Management System

**FinLedger** is a full-stack banking management system and double-entry financial ledger platform, built with **Java 21, Spring Boot 3, Spring Security 6, PostgreSQL, Flyway, React 19, Vite, Redux Toolkit, and Tailwind CSS**.

The project provides an end-to-end banking application featuring authenticated sessions, multi-account management (Savings & Current), instant deposits, cash withdrawals, account-to-account funds transfers, double-entry ledger bookkeeping, and immutable security audit trails.

The user interface was crafted using **Stitch** (following the *Sovereign Ledger* fintech design system) and engineered into modular React components, with debugging and architectural assistance from **ChatGPT** and **Claude**.

> **Project Status:** 🚀 Live in Production  
> 🌐 **Live Web Application:** [https://fin-ledger-kappa.vercel.app](https://fin-ledger-kappa.vercel.app)  
> ⚙️ **Backend REST API:** [https://finledger-1-6qag.onrender.com](https://finledger-1-6qag.onrender.com)  
> 🩺 **API Health Check:** [https://finledger-1-6qag.onrender.com/api/health](https://finledger-1-6qag.onrender.com/api/health)

---

## Architecture Overview

FinLedger is organized as a clean multi-package workspace:

```text
FinLedger/
├── Backend/          # Java 21 + Spring Boot 3 REST API with PostgreSQL, JPA & Flyway
├── Frontend/         # React 19 + Vite SPA with Redux Toolkit & Tailwind CSS
└── README.md         # Repository root overview
```

---

## Features

### Authentication & Security
* User registration and login with input validation
* JWT authentication with **HTTP-only secure cookies** (no client-side token exposure)
* Password hashing with BCrypt (`BCryptPasswordEncoder`)
* Account lockout after 5 consecutive failed login attempts (15-minute window)
* Spring Security 6 stateless filter chain and CORS protection
* Protected frontend routes and session hydration

### Account Management
* Multi-account support per user (Savings and Current Checking accounts)
* Automated 12-digit account number generation
* Balance tracking with strict non-negative constraints and PostgreSQL check constraints
* Privacy-first account masking (`•••• 1234`) with click-to-reveal and clipboard copy
* Role-based administration (User, Manager, Admin) for account block/unblock/close operations

### Transactions & Ledger
* **Instant Deposits**: Account balance top-ups with immediate ledger crediting
* **Withdrawals**: Balance checks with overdraft prevention
* **Account-to-Account Transfers**: Atomic debit and credit using PostgreSQL pessimistic row locking (`SELECT ... FOR UPDATE`) in deterministic order to prevent deadlocks
* **Cryptographic Idempotency**: Auto-generated UUID `Idempotency-Key` headers and SHA-256 request hashes on all mutating operations to prevent double-charges
* **Double-Entry Financial Ledger**: Immutable trail recording transaction references, credit/debit classifications, and running balances
* **Security Audit Trail**: Logs critical user events (logins, account creations, transfers) with timestamps and event descriptions
* **Async Email Alerts**: Non-blocking (`@Async`) banking alert emails via Gmail REST API / SMTP

---

## Tech Stack

### Frontend
* **Core:** React 19, Vite
* **Routing:** React Router v7
* **State Management:** Redux Toolkit, React-Redux
* **HTTP Client:** Axios (with cookie credentials and response interceptors)
* **Styling:** Tailwind CSS v4, Inter font, Google Material Symbols Outlined
* **UI/UX Design:** Designed with **Stitch** (*Sovereign Ledger* design system)

### Backend
* **Language:** Java 21 (LTS)
* **Framework:** Spring Boot 3.3.5 (Web, Data JPA, Security, Mail)
* **Database:** PostgreSQL 16 with Hibernate / Spring Data JPA & Flyway Migrations
* **Security & Auth:** Spring Security 6, JJWT (HS256), BCrypt, HTTP-only cookies
* **Email Service:** Async Gmail REST API (HTTPS) + JavaMailSender SMTP fallback

### Tooling & AI Assistance
* **Design System:** Stitch
* **AI Debugging & Pair Programming:** ChatGPT & Claude
* **API Testing:** Postman & PowerShell
* **Version Control:** Git, GitHub

---

## Repository Structure

```text
FinLedger/
│
├── Backend/
│   ├── src/main/
│   │   ├── java/com/finledger/
│   │   │   ├── FinLedgerApplication.java
│   │   │   ├── config/          # Security & CORS configuration
│   │   │   ├── controller/      # Auth, Account, Transaction, Health REST APIs
│   │   │   ├── entity/          # User, Account, Transaction, LedgerEntry, AuditLog
│   │   │   ├── exception/       # Custom ApiException & GlobalExceptionHandler
│   │   │   ├── repository/      # Spring Data JPA repositories & row locks
│   │   │   ├── security/        # JwtService & JwtAuthFilter
│   │   │   └── service/         # Auth, Account, Transaction, Audit, Email services
│   │   └── resources/
│   │       ├── application.yml
│   │       └── db/migration/    # Flyway SQL migrations
│   ├── docker-compose.yml       # Local PostgreSQL container
│   ├── Dockerfile               # Production container build
│   ├── LICENSE
│   ├── pom.xml                  # Maven build configuration
│   └── README.md                # Detailed Backend API documentation
│
├── Frontend/
│   ├── src/
│   │   ├── components/      # UI elements (TopBar, BottomNav, Badges, Modals)
│   │   ├── layouts/         # AppLayout shell
│   │   ├── pages/           # Dashboard, Accounts, Details, Transfer, Ledger, Profile
│   │   ├── routes/          # ProtectedRoute, PublicOnlyRoute, AppRoutes
│   │   ├── services/        # Axios API service layer (auth, accounts, transactions)
│   │   ├── store/           # Redux store (authSlice, accountsSlice)
│   │   └── utils/           # Formatters (INR currency, dates, account masks)
│   ├── package.json
│   ├── README.md            # Detailed Frontend documentation
│   └── vite.config.js       # Vite configuration with reverse proxy
│
└── README.md
```

---

## Quick Start

### Prerequisites
* **Java 21 (JDK)** and **Maven 3.9+**
* **PostgreSQL 16** (local or via `Backend/docker-compose.yml`)
* **Node.js** (v18+ for Frontend)

### 1. Clone the Repository

```bash
git clone https://github.com/fareedfk47/FinLedger.git
cd FinLedger
```

### 2. Setup the Backend

Start PostgreSQL via Docker:

```bash
cd Backend
docker compose up -d
```

Create a `.env` file in `Backend/` (see `Backend/.env.example` for reference):

```env
DB_URL=jdbc:postgresql://localhost:5432/finledger_db
DB_USERNAME=postgres
DB_PASSWORD=postgres
JWT_SECRETKEY=your_secret_key
FRONTEND_URL=http://localhost:5173
```

Start the Spring Boot server:

```bash
mvn spring-boot:run
# Backend server runs on http://localhost:8080
```

### 3. Setup the Frontend

Open a new terminal window:

```bash
cd Frontend
npm install
npm run dev
# Frontend dev server runs on http://localhost:5173
```

Open your browser and navigate to `http://localhost:5173`.

---

## Acknowledgments & Design Attribution

* **UI/UX Design**: Built using the **Stitch** design system (*Sovereign Ledger* mobile-first banking dashboard).
* **AI Debugging & Development**: Developed with pair programming and debugging assistance from **ChatGPT** and **Claude**.

---

## Author

**Fareed Khan**
* GitHub: [https://github.com/fareedfk47](https://github.com/fareedfk47)
* LinkedIn: [https://linkedin.com/in/fareed-khan-174141246](https://linkedin.com/in/fareed-khan-174141246)

---

## License

This project is licensed under the MIT License.
