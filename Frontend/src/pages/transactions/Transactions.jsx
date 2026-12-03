import { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { getMyTransactions } from "../../services/transactionService";
import {
  formatCurrency,
  formatDate,
  getTransactionTypeLabel,
  formatAccountRef,
  formatTransactionFlow,
} from "../../utils/formatters";
import Spinner from "../../components/ui/Spinner";
import Pagination from "../../components/ui/Pagination";
import EmptyState from "../../components/ui/EmptyState";
import TransactionBadge from "../../components/ui/TransactionBadge";

function Transactions() {
  const accounts = useSelector((state) => state.accounts.accounts) || [];
  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [selectedAccount, setSelectedAccount] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    async function loadTransactions() {
      setIsLoading(true);
      setError("");
      try {
        const data = await getMyTransactions(page, 10, selectedAccount);
        if (data.transactions) {
          setTransactions(data.transactions);
          setPagination(data.pagination);
        }
      } catch (err) {
        setError(
          err.response?.data?.message || "Failed to load transaction history."
        );
      } finally {
        setIsLoading(false);
      }
    }

    loadTransactions();
  }, [page, selectedAccount]);

  const filtered = transactions.filter((txn) => {
    const matchesType =
      filterType === "all" ? true : txn.type === filterType;
    const matchesSearch =
      !searchQuery ||
      (txn.description &&
        txn.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      txn._id.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesSearch;
  });

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
          Transactions
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          History of all deposits, withdrawals, and transfers
        </p>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 flex-wrap">
        <div className="flex flex-col sm:flex-row gap-2 flex-1">
          <div className="relative flex-1 max-w-xs">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[17px] text-slate-400">
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search description or ID..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
            />
          </div>

          {accounts.length > 0 && (
            <select
              value={selectedAccount}
              onChange={(e) => {
                setSelectedAccount(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by account"
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-700 outline-none focus:border-slate-900"
            >
              <option value="">All accounts</option>
              {accounts.map((acc) => (
                <option key={acc.accountNumber} value={acc.accountNumber}>
                  {formatAccountRef(acc.accountType, acc.accountNumber)}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {["all", "deposit", "withdraw", "transfer"].map((type) => {
            const isSelected = filterType === type;
            return (
              <button
                key={type}
                type="button"
                onClick={() => setFilterType(type)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium shrink-0 transition-colors ${
                  isSelected
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {type === "all" ? "All" : getTransactionTypeLabel(type)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Transactions List */}
      <div className="rounded-xl bg-white border border-slate-200 overflow-hidden divide-y divide-slate-100">
        {isLoading ? (
          <div className="py-16 flex justify-center">
            <Spinner size="md" />
          </div>
        ) : error ? (
          <div className="p-8 text-center text-xs text-red-600 font-medium">
            {error}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="receipt_long"
            title="No transactions found"
            message={
              searchQuery || filterType !== "all" || selectedAccount
                ? "Try clearing your search or changing the filters."
                : "You have not made any transactions yet."
            }
          />
        ) : (
          filtered.map((txn) => {
            const isCredit = txn.type === "deposit" || txn.incoming;
            const accountInfo = formatTransactionFlow(txn);

            return (
              <div
                key={txn._id}
                className="flex items-center justify-between px-4 py-3.5 hover:bg-slate-50/70 transition-colors gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs sm:text-sm font-medium text-slate-900 truncate">
                      {txn.description || getTransactionTypeLabel(txn.type)}
                    </span>
                    <TransactionBadge type={txn.type} />
                  </div>

                  <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500 flex-wrap">
                    <span className="font-mono">{formatDate(txn.createdAt)}</span>
                    {accountInfo && <span>· {accountInfo}</span>}
                    {txn.balanceAfter != null && (
                      <span>· Balance {formatCurrency(txn.balanceAfter)}</span>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`text-sm font-semibold tabular-nums block ${
                      isCredit ? "text-emerald-700" : "text-slate-900"
                    }`}
                  >
                    {isCredit ? "+" : "-"}
                    {formatCurrency(txn.amount)}
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    TXN #{txn._id.slice(-8).toUpperCase()}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>

      {pagination && (
        <Pagination
          pagination={pagination}
          onNext={() => setPage((p) => p + 1)}
          onPrev={() => setPage((p) => Math.max(1, p - 1))}
        />
      )}
    </div>
  );
}

export default Transactions;
