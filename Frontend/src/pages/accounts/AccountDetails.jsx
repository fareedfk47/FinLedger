import { useState, useEffect } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import { updateAccount } from "../../store/accountsSlice";
import { getAccountByNumber, updateAccountPin } from "../../services/accountService";
import { deposit, withdraw } from "../../services/transactionService";
import { formatCurrency, formatDate, maskAccountNumber } from "../../utils/formatters";
import Spinner from "../../components/ui/Spinner";
import StatusBadge from "../../components/ui/StatusBadge";
import { useToast } from "../../components/ui/useToast";

function AccountDetails() {
  const { accountNumber } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { showToast, ToastComponent } = useToast();

  const [account, setAccount] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const defaultAction = searchParams.get("action") === "withdraw" ? "withdraw" : "deposit";
  const [activeTab, setActiveTab] = useState(defaultAction);

  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [pin, setPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [isSavingPin, setIsSavingPin] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    async function loadAccount() {
      setIsLoading(true);
      setError("");
      try {
        const res = await getAccountByNumber(accountNumber);
        if (res.account) {
          setAccount(res.account);
          dispatch(updateAccount(res.account));
        }
      } catch (err) {
        setError(err.response?.data?.message || "Failed to load account details.");
      } finally {
        setIsLoading(false);
      }
    }

    if (accountNumber) loadAccount();
  }, [accountNumber, dispatch]);

  const handleTransaction = async (e) => {
    e.preventDefault();
    setFormError("");

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      setFormError("Amount must be greater than zero.");
      return;
    }

    if (activeTab === "withdraw" && account && numAmount > account.balance) {
      setFormError(
        `Insufficient balance. Available balance is ${formatCurrency(account.balance)}.`
      );
      return;
    }

    if (!/^\d{4,6}$/.test(pin)) {
      setFormError("Please enter your 4 to 6 digit account PIN.");
      return;
    }

    setIsSubmitting(true);

    try {
      if (activeTab === "deposit") {
        await deposit(accountNumber, numAmount, description.trim(), pin);
        showToast(`Deposited ${formatCurrency(numAmount)}.`, "success");
      } else {
        await withdraw(accountNumber, numAmount, description.trim(), pin);
        showToast(`Withdrew ${formatCurrency(numAmount)}.`, "success");
      }

      const updated = await getAccountByNumber(accountNumber);
      if (updated.account) {
        setAccount(updated.account);
        dispatch(updateAccount(updated.account));
      }

      setAmount("");
      setDescription("");
      setPin("");
    } catch (err) {
      setFormError(
        err.response?.data?.message || `Failed to process ${activeTab}.`
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetInitialPin = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!/^\d{4,6}$/.test(newPin)) {
      setFormError("PIN must be 4 to 6 digits.");
      return;
    }
    setIsSavingPin(true);
    try {
      const res = await updateAccountPin(accountNumber, newPin, "");
      if (res.account) {
        setAccount(res.account);
        dispatch(updateAccount(res.account));
      }
      setNewPin("");
      showToast("Account PIN set.", "success");
    } catch (err) {
      setFormError(err.response?.data?.message || "Could not set PIN.");
    } finally {
      setIsSavingPin(false);
    }
  };

  const copyToClipboard = () => {
    if (account?.accountNumber) {
      navigator.clipboard.writeText(account.accountNumber);
      showToast("Account number copied", "success");
    }
  };

  const quickPillAmounts = [500, 1000, 2000, 5000, 10000];

  if (isLoading) {
    return (
      <div className="py-20 flex justify-center items-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !account) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 text-center">
        <h2 className="text-base font-semibold text-slate-900 mb-1">
          Account not found
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          {error || "We could not find the requested account."}
        </p>
        <button
          onClick={() => navigate("/accounts")}
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium"
        >
          Back to accounts
        </button>
      </div>
    );
  }

  const isCurrent = account.accountType === "current";

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {ToastComponent}

      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate("/accounts")}
          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <span className="material-symbols-outlined text-[16px]">arrow_back</span>
          Back to accounts
        </button>
        <StatusBadge status={account.status} />
      </div>

      {/* Account Summary Card */}
      <section className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <span className="text-xs font-medium text-slate-500">
              {isCurrent ? "Current account" : "Savings account"} ·{" "}
              {account.currency || "INR"}
            </span>
            <div className="text-3xl font-semibold tracking-tight text-slate-900 mt-1 tabular-nums">
              {formatCurrency(account.balance)}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-mono text-slate-700">
              {revealed ? account.accountNumber : maskAccountNumber(account.accountNumber)}
            </span>
            <button
              type="button"
              onClick={() => setRevealed(!revealed)}
              className="text-slate-400 hover:text-slate-700"
              title="Toggle visibility"
            >
              <span className="material-symbols-outlined text-[15px]">
                {revealed ? "visibility_off" : "visibility"}
              </span>
            </button>
            <button
              type="button"
              onClick={copyToClipboard}
              className="text-slate-400 hover:text-slate-700"
              title="Copy account number"
            >
              <span className="material-symbols-outlined text-[15px]">
                content_copy
              </span>
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span>Opened {formatDate(account.createdAt)}</span>
            <button
              type="button"
              onClick={() => navigate(`/ledger?account=${account.accountNumber}`)}
              className="font-medium text-slate-900 hover:underline"
            >
              View ledger
            </button>
          </div>
        </div>
      </section>

      {/* Deposit / Withdraw Form */}
      <section className="rounded-xl bg-white p-5 sm:p-6 border border-slate-200 space-y-4">
        <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => {
              setActiveTab("deposit");
              setFormError("");
            }}
            className={`py-2 rounded-md text-xs font-medium transition-colors ${
              activeTab === "deposit"
                ? "bg-white text-slate-900 shadow-xs font-semibold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Deposit
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("withdraw");
              setFormError("");
            }}
            className={`py-2 rounded-md text-xs font-medium transition-colors ${
              activeTab === "withdraw"
                ? "bg-white text-slate-900 shadow-xs font-semibold"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Withdraw
          </button>
        </div>

        {formError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
            {formError}
          </div>
        )}

        {account.pinSet === false && (
          <form
            onSubmit={handleSetInitialPin}
            className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
          >
            <span className="text-xs text-amber-900 font-medium">
              Set a 4–6 digit PIN for this account before transacting.
            </span>
            <div className="flex items-center gap-2">
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                placeholder="4–6 digit PIN"
                className="w-32 h-8 px-2.5 rounded-md border border-amber-300 bg-white text-xs text-slate-900 outline-none focus:border-slate-900"
              />
              <button
                type="submit"
                disabled={isSavingPin}
                className="h-8 px-3 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
              >
                {isSavingPin ? "Saving..." : "Set PIN"}
              </button>
            </div>
          </form>
        )}

        <form onSubmit={handleTransaction} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 block">
              Amount to {activeTab === "deposit" ? "deposit" : "withdraw"}
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-sm font-medium text-slate-500">
                ₹
              </span>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full h-11 pl-8 pr-3 rounded-lg border border-slate-300 bg-white text-slate-900 font-semibold text-base tabular-nums placeholder:text-slate-400 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {quickPillAmounts.map((pill) => (
              <button
                key={pill}
                type="button"
                onClick={() => setAmount(pill.toString())}
                className="px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
              >
                +₹{pill.toLocaleString("en-IN")}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 block">
                Note (optional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Salary, ATM cash, Bill payment"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-700 block">
                Account PIN
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                required
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                placeholder="Enter 4–6 digit PIN"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm tracking-widest text-slate-900 placeholder:text-slate-400 placeholder:tracking-normal outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting || account.status !== "active" || account.pinSet === false}
            className="w-full h-10 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting && <Spinner size="sm" />}
            <span>
              {isSubmitting
                ? "Processing..."
                : account.status !== "active"
                ? "Account not active"
                : activeTab === "deposit"
                ? "Confirm deposit"
                : "Confirm withdrawal"}
            </span>
          </button>
        </form>
      </section>
    </div>
  );
}

export default AccountDetails;
