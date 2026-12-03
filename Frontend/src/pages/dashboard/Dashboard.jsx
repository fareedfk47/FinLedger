import { useState, useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router-dom";
import { setAccounts } from "../../store/accountsSlice";
import { getMyAccounts } from "../../services/accountService";
import { getMyTransactions } from "../../services/transactionService";
import { getAiInsights } from "../../services/aiService";
import { formatCurrency, formatDateShort, maskAccountNumber, formatTransactionFlow } from "../../utils/formatters";
import Spinner from "../../components/ui/Spinner";
import StatusBadge from "../../components/ui/StatusBadge";
import EmptyState from "../../components/ui/EmptyState";

function Dashboard() {
  const user = useSelector((state) => state.auth.user);
  const accounts = useSelector((state) => state.accounts.accounts) || [];
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [showBalance, setShowBalance] = useState(true);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [isLoadingTxns, setIsLoadingTxns] = useState(true);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(false);
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState("");
  const [aiError, setAiError] = useState("");
  const [isLoadingAi, setIsLoadingAi] = useState(false);

  const handleAskAi = async (promptText = aiQuestion) => {
    setIsLoadingAi(true);
    setAiError("");
    try {
      const data = await getAiInsights(promptText);
      setAiAnswer(data.answer || "");
    } catch (err) {
      setAiAnswer("");
      setAiError(err.response?.data?.message || "Could not generate insights.");
    } finally {
      setIsLoadingAi(false);
    }
  };

  const totalBalance = accounts.reduce((acc, curr) => acc + (curr.balance || 0), 0);
  const savingsAccount = accounts.find((a) => a.accountType === "savings");
  const currentAccount = accounts.find((a) => a.accountType === "current");

  const savingsBalance = savingsAccount?.balance || 0;
  const currentBalance = currentAccount?.balance || 0;

  useEffect(() => {
    async function loadData() {
      setIsLoadingAccounts(true);
      try {
        const accData = await getMyAccounts();
        if (accData.accounts) {
          dispatch(setAccounts(accData.accounts));
        }
      } catch {
        // Silently handled in UI state
      } finally {
        setIsLoadingAccounts(false);
      }

      setIsLoadingTxns(true);
      try {
        const txnData = await getMyTransactions(1, 5);
        if (txnData.transactions) {
          setRecentTransactions(txnData.transactions);
        }
      } catch {
        // Silently handled in UI state
      } finally {
        setIsLoadingTxns(false);
      }
    }

    loadData();
  }, [dispatch]);

  const firstName = user?.name?.split(" ")[0] || "Client";

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Overview
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Welcome back, {firstName}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() =>
              navigate(
                accounts.length > 0
                  ? `/accounts/${accounts[0].accountNumber}?action=deposit`
                  : "/accounts"
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px] text-emerald-700">
              south
            </span>
            Deposit
          </button>
          <button
            type="button"
            onClick={() =>
              navigate(
                accounts.length > 0
                  ? `/accounts/${accounts[0].accountNumber}?action=withdraw`
                  : "/accounts"
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px] text-slate-600">
              north
            </span>
            Withdraw
          </button>
          <button
            type="button"
            onClick={() => navigate("/transfer")}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]">sync_alt</span>
            Transfer
          </button>
        </div>
      </div>

      {/* Balance Summary Card */}
      <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500">
                Total balance
              </span>
              <button
                type="button"
                aria-label="Toggle balance visibility"
                onClick={() => setShowBalance(!showBalance)}
                className="text-slate-400 hover:text-slate-700 transition-colors flex items-center"
              >
                <span className="material-symbols-outlined text-[16px]">
                  {showBalance ? "visibility" : "visibility_off"}
                </span>
              </button>
            </div>
            <div className="text-3xl font-semibold tracking-tight text-slate-900 tabular-nums mt-1">
              {showBalance ? formatCurrency(totalBalance) : "₹ ••••••"}
            </div>
          </div>

          <div className="flex items-center gap-5 flex-wrap text-xs border-t sm:border-t-0 pt-3 sm:pt-0 border-slate-100">
            {savingsAccount && (
              <div>
                <span className="text-slate-500 block">Savings</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {showBalance ? formatCurrency(savingsBalance) : "••••"}
                </span>
              </div>
            )}
            {currentAccount && (
              <div>
                <span className="text-slate-500 block">Current</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {showBalance ? formatCurrency(currentBalance) : "••••"}
                </span>
              </div>
            )}
            {accounts.length === 0 && !isLoadingAccounts && (
              <span className="text-slate-500">No active accounts yet</span>
            )}
          </div>
        </div>
      </section>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Accounts */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Accounts</h2>
              <Link
                to="/accounts"
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                Manage accounts
              </Link>
            </div>

            {isLoadingAccounts ? (
              <div className="py-8 flex justify-center rounded-xl bg-white border border-slate-200">
                <Spinner size="md" />
              </div>
            ) : accounts.length === 0 ? (
              <div className="p-6 rounded-xl bg-white border border-slate-200 text-center">
                <p className="text-xs text-slate-500 mb-3">
                  You do not have any bank accounts yet.
                </p>
                <Link
                  to="/accounts"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                >
                  Open account
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {accounts.map((acc) => (
                  <div
                    key={acc._id || acc.accountNumber}
                    onClick={() => navigate(`/accounts/${acc.accountNumber}`)}
                    className="p-4 rounded-xl bg-white border border-slate-200 hover:border-slate-300 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-xs font-medium text-slate-600">
                        {acc.accountType === "savings" ? "Savings" : "Current"}
                      </span>
                      <StatusBadge status={acc.status} />
                    </div>
                    <div className="text-lg font-semibold text-slate-900 tabular-nums">
                      {showBalance ? formatCurrency(acc.balance) : "₹ ••••••"}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono mt-1">
                      {maskAccountNumber(acc.accountNumber)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Transactions */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">
                Recent transactions
              </h2>
              <Link
                to="/transactions"
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                View all
              </Link>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden divide-y divide-slate-100">
              {isLoadingTxns ? (
                <div className="py-10 flex justify-center">
                  <Spinner size="md" />
                </div>
              ) : recentTransactions.length === 0 ? (
                <EmptyState
                  icon="receipt"
                  title="No transactions yet"
                  message="Deposits, withdrawals, and transfers will appear here."
                  action={{
                    label: "Deposit funds",
                    onClick: () => {
                      if (accounts.length > 0) {
                        navigate(`/accounts/${accounts[0].accountNumber}?action=deposit`);
                      } else {
                        navigate("/accounts");
                      }
                    },
                  }}
                />
              ) : (
                recentTransactions.map((txn) => {
                  const isDeposit = txn.type === "deposit";
                  const isWithdraw = txn.type === "withdraw";
                  const isCredit = isDeposit || txn.incoming;
                  const accountInfo = formatTransactionFlow(txn);

                  return (
                    <div
                      key={txn._id}
                      className="flex items-center justify-between px-4 py-3 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0 pr-3">
                        <p className="text-xs sm:text-sm font-medium text-slate-900 truncate">
                          {txn.description ||
                            (isDeposit
                              ? "Deposit"
                              : isWithdraw
                              ? "Withdrawal"
                              : "Transfer")}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                          {formatDateShort(txn.createdAt)}
                          {accountInfo ? ` · ${accountInfo}` : ""} ·{" "}
                          <span className="capitalize">{txn.status}</span>
                        </p>
                      </div>

                      <span
                        className={`text-xs sm:text-sm font-semibold shrink-0 tabular-nums ${
                          isCredit ? "text-emerald-700" : "text-slate-900"
                        }`}
                      >
                        {isCredit ? "+" : "-"}
                        {formatCurrency(txn.amount)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>

        {/* Account Assistant */}
        <aside className="lg:col-span-5 rounded-xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Account assistant
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ask about balances, transfers, or recent activity.
              </p>
            </div>
            <button
              type="button"
              disabled={isLoadingAi}
              onClick={() => handleAskAi("")}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-800 disabled:opacity-50 transition-colors shrink-0"
            >
              {isLoadingAi ? "Working..." : "Summarize"}
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (aiQuestion.trim()) handleAskAi(aiQuestion);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              maxLength={500}
              value={aiQuestion}
              onChange={(e) => setAiQuestion(e.target.value)}
              placeholder="Ask a question..."
              className="flex-1 h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
            />
            <button
              type="submit"
              disabled={isLoadingAi || !aiQuestion.trim()}
              className="px-3 h-9 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50 transition-colors"
            >
              Ask
            </button>
          </form>

          {aiError && <p className="text-xs text-red-600">{aiError}</p>}
          {aiAnswer && (
            <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 text-xs text-slate-700 whitespace-pre-line leading-relaxed space-y-1">
              {aiAnswer.split("\n").map((line, i) => (
                <p key={i}>
                  {line
                    .replace(/^\*\s+/, "• ")
                    .split(/(\*\*.*?\*\*)/g)
                    .map((part, j) =>
                      part.startsWith("**") && part.endsWith("**") ? (
                        <strong key={j} className="font-semibold text-slate-900">
                          {part.slice(2, -2)}
                        </strong>
                      ) : (
                        part
                      )
                    )}
                </p>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

export default Dashboard;
