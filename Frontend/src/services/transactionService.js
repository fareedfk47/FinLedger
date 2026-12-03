import axiosInstance from "./axiosInstance";

/**
 * Generate a unique idempotency key (UUID v4).
 * Required for deposit, withdraw, and transfer.
 */
function generateIdempotencyKey() {
  return crypto.randomUUID();
}

/**
 * POST /api/transactions/deposit
 * Headers: Idempotency-Key
 * Body: { accountNumber, amount, description? }
 * Returns: { user, transaction }
 */
export async function deposit(accountNumber, amount, description = "", pin = "") {
  const response = await axiosInstance.post(
    "/transactions/deposit",
    { accountNumber, amount, description, pin },
    { headers: { "Idempotency-Key": generateIdempotencyKey() } }
  );
  return response.data;
}

/**
 * POST /api/transactions/withdraw
 * Headers: Idempotency-Key
 * Body: { accountNumber, amount, description?, pin }
 * Returns: { user, transaction }
 */
export async function withdraw(accountNumber, amount, description = "", pin = "") {
  const response = await axiosInstance.post(
    "/transactions/withdraw",
    { accountNumber, amount, description, pin },
    { headers: { "Idempotency-Key": generateIdempotencyKey() } }
  );
  return response.data;
}

/**
 * POST /api/transactions/transfer
 * Headers: Idempotency-Key
 * Body: { fromAccountNumber, toAccountNumber, amount, description?, pin }
 * Returns: { user, transaction }
 */
export async function transfer(
  fromAccountNumber,
  toAccountNumber,
  amount,
  description = "",
  pin = ""
) {
  const response = await axiosInstance.post(
    "/transactions/transfer",
    { fromAccountNumber, toAccountNumber, amount, description, pin },
    { headers: { "Idempotency-Key": generateIdempotencyKey() } }
  );
  return response.data;
}

/**
 * GET /api/transactions?page=&limit=
 * Returns: { transactions[], pagination }
 */
export async function getMyTransactions(page = 1, limit = 10, accountNumber = "") {
  const params = { page, limit };
  if (accountNumber) params.accountNumber = accountNumber;
  const response = await axiosInstance.get("/transactions", { params });
  return response.data;
}

/**
 * GET /api/transactions/ledger?page=&limit=
 * Returns: { ledger[], pagination }
 */
export async function getMyLedger(page = 1, limit = 10, accountNumber = "") {
  const params = { page, limit };
  if (accountNumber) params.accountNumber = accountNumber;
  const response = await axiosInstance.get("/transactions/ledger", { params });
  return response.data;
}

/**
 * GET /api/transactions/audit-logs?page=&limit=
 * Returns: { auditLogs[], pagination }
 */
export async function getMyAuditLogs(page = 1, limit = 10) {
  const response = await axiosInstance.get("/transactions/audit-logs", {
    params: { page, limit },
  });
  return response.data;
}
