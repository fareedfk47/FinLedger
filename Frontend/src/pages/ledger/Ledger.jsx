import { useState, useEffect } from "react";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { getMyLedger } from "../../services/transactionService";
import {
  formatCurrency,
  formatDate,
  formatAccountRef,
  formatCounterparty,
} from "../../utils/formatters";
import Spinner from "../../components/ui/Spinner";
import Pagination from "../../components/ui/Pagination";
import EmptyState from "../../components/ui/EmptyState";
import TransactionBadge from "../../components/ui/TransactionBadge";

function Ledger() {
  const accounts = useSelector((state) => state.accounts.accounts) || [];
  const [searchParams, setSearchParams] = useSearchParams();
  const [ledgerEntries, setLedgerEntries] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [selectedAccount, setSelectedAccount] = useState(
    () => searchParams.get("account") || ""
  );
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterType, setFilterType] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    async function loadLedger() {
      setIsLoading(true);
      setError("");
      try {
        const data = await getMyLedger(page, 10, selectedAccount);
        if (data.ledger) {
          setLedgerEntries(data.ledger);
          setPagination(data.pagination);
        }
      } catch (err) {
        setError(
          err.response?.data?.message || "Failed to load ledger entries."
        );
      } finally {
        setIsLoading(false);
      }
    }

    loadLedger();
  }, [page, selectedAccount]);

  const handleAccountChange = (accNum) => {
    setSelectedAccount(accNum);
    setPage(1);
    if (accNum) {
      setSearchParams({ account: accNum });
    } else {
      setSearchParams({});
    }
  };

  const totalInflow = ledgerEntries
    .filter((l) => l.type === "credit")
    .reduce((sum, l) => sum + (l.amount || 0), 0);

  const totalOutflow = ledgerEntries
    .filter((l) => l.type === "debit")
    .reduce((sum, l) => sum + (l.amount || 0), 0);

  const netVariance = totalInflow - totalOutflow;

  const filtered = ledgerEntries.filter((item) => {
    const matchesType =
      filterType === "all" ? true : item.type === filterType;
    const matchesSearch =
      !searchQuery ||
      (item.description &&
        item.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      item._id.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesSearch;
  });

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
          Ledger
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Double-entry credit and debit records with running balance
        </p>
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
        <div className="flex items-center justify-between sm:block p-3 sm:p-3.5 rounded-xl bg-white border border-slate-200">
          <span className="text-[11px] font-medium text-slate-500 sm:block">
            Credits (page)
          </span>
          <span className="text-sm sm:text-lg font-semibold text-emerald-700 sm:mt-0.5 sm:block tabular-nums">
            {formatCurrency(totalInflow)}
          </span>
        </div>

        <div className="flex items-center justify-between sm:block p-3 sm:p-3.5 rounded-xl bg-white border border-slate-200">
          <span className="text-[11px] font-medium text-slate-500 sm:block">
            Debits (page)
          </span>
          <span className="text-sm sm:text-lg font-semibold text-red-600 sm:mt-0.5 sm:block tabular-nums">
            {formatCurrency(totalOutflow)}
          </span>
        </div>

        <div className="flex items-center justify-between sm:block p-3 sm:p-3.5 rounded-xl bg-white border border-slate-200">
          <span className="text-[11px] font-medium text-slate-500 sm:block">
            Net
          </span>
          <span className="text-sm sm:text-lg font-semibold text-slate-900 sm:mt-0.5 sm:block tabular-nums">
            {netVariance >= 0 ? "+" : ""}
            {formatCurrency(netVariance)}
          </span>
        </div>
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
              placeholder="Search memo or reference..."
              className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
            />
          </div>

          {accounts.length > 0 && (
            <select
              value={selectedAccount}
              onChange={(e) => handleAccountChange(e.target.value)}
              aria-label="Filter ledger by account"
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

        <div className="flex items-center gap-1.5">
          {[
            { key: "all", label: "All" },
            { key: "credit", label: "Credits" },
            { key: "debit", label: "Debits" },
          ].map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setFilterType(opt.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filterType === opt.key
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Ledger Rows */}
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
            title="No ledger entries"
            message={
              searchQuery || filterType !== "all" || selectedAccount
                ? "No entries match your search or filter."
                : "Ledger lines will appear automatically after deposits, withdrawals, or transfers."
            }
          />
        ) : (
          filtered.map((item) => {
            const isCredit = item.type === "credit";
            const accountLabel = formatAccountRef(
              item.accountType,
              item.accountNumber
            );
            let partyInfo = "";
            if (item.transactionType === "transfer") {
              if (!isCredit && item.toAccountNumber) {
                partyInfo = `To ${formatCounterparty(
                  item.toAccountType,
                  item.toAccountNumber,
                  item.toOwnerName
                )}`;
              } else if (isCredit && item.fromAccountNumber) {
                partyInfo = `From ${formatCounterparty(
                  item.fromAccountType,
                  item.fromAccountNumber,
                  item.fromOwnerName
                )}`;
              }
            }

            return (
              <div
                key={item._id}
                className="flex items-center justify-between px-4 py-3.5 hover:bg-slate-50/70 transition-colors gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs sm:text-sm font-medium text-slate-900 truncate">
                      {item.description || (isCredit ? "Credit" : "Debit")}
                    </span>
                    <TransactionBadge ledgerType={item.type} />
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500 flex-wrap">
                    <span className="font-mono">{formatDate(item.createdAt)}</span>
                    {accountLabel && <span>· {accountLabel}</span>}
                    {partyInfo && <span>· {partyInfo}</span>}
                    <span className="font-mono">
                      · REF-{item._id.slice(-6).toUpperCase()}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`text-sm font-semibold tabular-nums block ${
                      isCredit ? "text-emerald-700" : "text-red-600"
                    }`}
                  >
                    {isCredit ? "+" : "-"}
                    {formatCurrency(item.amount)}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    Bal {formatCurrency(item.balanceAfter)}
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

export default Ledger;
