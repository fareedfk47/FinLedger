import { useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { addAccount, updateAccount } from "../../store/accountsSlice";
import { createAccount, updateAccountPin } from "../../services/accountService";
import { formatCurrency, maskAccountNumber } from "../../utils/formatters";
import Spinner from "../../components/ui/Spinner";
import StatusBadge from "../../components/ui/StatusBadge";
import EmptyState from "../../components/ui/EmptyState";
import { useToast } from "../../components/ui/useToast";

function Accounts() {
  const accounts = useSelector((state) => state.accounts.accounts) || [];
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { showToast, ToastComponent } = useToast();

  const [revealedAccounts, setRevealedAccounts] = useState({});
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [newAccountType, setNewAccountType] = useState("savings");
  const [newAccountPin, setNewAccountPin] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");

  const [pinTarget, setPinTarget] = useState(null);
  const [currentPin, setCurrentPin] = useState("");
  const [nextPin, setNextPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [isUpdatingPin, setIsUpdatingPin] = useState(false);

  const totalBalance = accounts.reduce((acc, curr) => acc + (curr.balance || 0), 0);
  const activeCount = accounts.filter((a) => a.status === "active").length;

  const toggleMask = (accountNumber) => {
    setRevealedAccounts((prev) => ({
      ...prev,
      [accountNumber]: !prev[accountNumber],
    }));
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    showToast("Account number copied", "success");
  };

  const handleOpenAccount = async (e) => {
    e.preventDefault();
    setModalError("");
    if (!/^\d{4,6}$/.test(newAccountPin)) {
      setModalError("Please enter a 4 to 6 digit numeric PIN.");
      return;
    }
    setIsSubmitting(true);

    try {
      const res = await createAccount(newAccountType, newAccountPin);
      if (res.account) {
        dispatch(addAccount(res.account));
        showToast(
          `${newAccountType === "savings" ? "Savings" : "Current"} account created.`,
          "success"
        );
        setNewAccountPin("");
        setIsModalOpen(false);
      }
    } catch (err) {
      setModalError(
        err.response?.data?.message || "Could not create account. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSavePin = async (e) => {
    e.preventDefault();
    setPinError("");
    if (!/^\d{4,6}$/.test(nextPin)) {
      setPinError("New PIN must be 4 to 6 digits.");
      return;
    }
    setIsUpdatingPin(true);
    try {
      const res = await updateAccountPin(pinTarget.accountNumber, nextPin, currentPin);
      if (res.account) {
        dispatch(updateAccount(res.account));
      }
      showToast("Account PIN saved.", "success");
      setPinTarget(null);
      setCurrentPin("");
      setNextPin("");
    } catch (err) {
      setPinError(err.response?.data?.message || "Could not update PIN.");
    } finally {
      setIsUpdatingPin(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {ToastComponent}

      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
            Accounts
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage your savings and current accounts
          </p>
        </div>
        <button
          onClick={() => {
            setModalError("");
            setIsModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors shrink-0"
          type="button"
        >
          <span className="material-symbols-outlined text-[16px]">add</span>
          Open account
        </button>
      </div>

      {/* Summary Bar */}
      <section className="rounded-xl bg-white border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-xs font-medium text-slate-500">Total balance</span>
          <div className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 mt-0.5 tabular-nums">
            {formatCurrency(totalBalance)}
          </div>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span>
            <strong className="font-semibold text-slate-900">{activeCount}</strong>{" "}
            active {activeCount === 1 ? "account" : "accounts"}
          </span>
          <button
            type="button"
            onClick={() => navigate("/ledger")}
            className="font-medium text-slate-900 hover:underline"
          >
            View ledger
          </button>
        </div>
      </section>

      {/* Accounts Grid */}
      {accounts.length === 0 ? (
        <div className="rounded-xl bg-white border border-slate-200 p-6">
          <EmptyState
            icon="account_balance_wallet"
            title="No accounts yet"
            message="Open a savings or current account to start depositing and transferring funds."
            action={{
              label: "Open account",
              onClick: () => setIsModalOpen(true),
            }}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {accounts.map((acc) => {
            const isRevealed = revealedAccounts[acc.accountNumber];
            const isCurrent = acc.accountType === "current";

            return (
              <div
                key={acc._id || acc.accountNumber}
                className="rounded-xl bg-white p-5 border border-slate-200 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {isCurrent ? "Current account" : "Savings account"}
                      </h3>
                      <StatusBadge status={acc.status} />
                    </div>

                    <div className="flex items-center gap-1.5 mt-1.5">
                      <span className="text-xs text-slate-500 font-mono">
                        {isRevealed
                          ? acc.accountNumber
                          : maskAccountNumber(acc.accountNumber)}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleMask(acc.accountNumber)}
                        className="text-slate-400 hover:text-slate-700 p-0.5"
                        title="Toggle visibility"
                      >
                        <span className="material-symbols-outlined text-[15px]">
                          {isRevealed ? "visibility_off" : "visibility"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(acc.accountNumber)}
                        className="text-slate-400 hover:text-slate-700 p-0.5"
                        title="Copy account number"
                      >
                        <span className="material-symbols-outlined text-[15px]">
                          content_copy
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-3 border-t border-slate-100">
                  <div>
                    <span className="text-[11px] text-slate-500 block">
                      Available balance
                    </span>
                    <span className="text-xl font-semibold text-slate-900 tracking-tight tabular-nums">
                      {formatCurrency(acc.balance)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPinTarget(acc);
                        setCurrentPin("");
                        setNextPin("");
                        setPinError("");
                      }}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                        acc.pinSet
                          ? "border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                          : "border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800"
                      }`}
                    >
                      {acc.pinSet ? "Change PIN" : "Set PIN"}
                    </button>
                    <button
                      onClick={() => navigate(`/accounts/${acc.accountNumber}`)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      Deposit / Withdraw
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Open Account Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-lg border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Open new account
              </h2>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-700"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {modalError && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {modalError}
              </div>
            )}

            <form onSubmit={handleOpenAccount} className="space-y-4">
              <p className="text-xs text-slate-500 leading-relaxed">
                Select an account type. A new account number is assigned with a zero starting balance.
              </p>

              <div className="space-y-2">
                <label
                  onClick={() => setNewAccountType("savings")}
                  className={`flex items-center justify-between p-3.5 rounded-lg border cursor-pointer transition-colors ${
                    newAccountType === "savings"
                      ? "border-slate-900 bg-slate-50"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div>
                    <span className="text-xs font-semibold text-slate-900 block">
                      Savings account
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Everyday deposits and personal savings
                    </span>
                  </div>
                  <input
                    type="radio"
                    name="accountType"
                    checked={newAccountType === "savings"}
                    onChange={() => setNewAccountType("savings")}
                    className="w-4 h-4 accent-slate-900"
                  />
                </label>

                <label
                  onClick={() => setNewAccountType("current")}
                  className={`flex items-center justify-between p-3.5 rounded-lg border cursor-pointer transition-colors ${
                    newAccountType === "current"
                      ? "border-slate-900 bg-slate-50"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <div>
                    <span className="text-xs font-semibold text-slate-900 block">
                      Current account
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Frequent transfers and operating balances
                    </span>
                  </div>
                  <input
                    type="radio"
                    name="accountType"
                    checked={newAccountType === "current"}
                    onChange={() => setNewAccountType("current")}
                    className="w-4 h-4 accent-slate-900"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 block">
                  Account PIN (4–6 digits)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={newAccountPin}
                  onChange={(e) => setNewAccountPin(e.target.value.replace(/\D/g, ""))}
                  placeholder="Enter 4–6 digit PIN"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm tracking-widest text-slate-900 placeholder:text-slate-400 placeholder:tracking-normal outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-60"
                >
                  {isSubmitting && <Spinner size="sm" />}
                  <span>{isSubmitting ? "Creating..." : "Create account"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Set / Change PIN Modal */}
      {pinTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-lg border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                {pinTarget.pinSet ? "Change account PIN" : "Set account PIN"}
              </h2>
              <button
                onClick={() => setPinTarget(null)}
                className="text-slate-400 hover:text-slate-700"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            {pinError && (
              <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {pinError}
              </div>
            )}

            <form onSubmit={handleSavePin} className="space-y-4">
              {pinTarget.pinSet && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 block">
                    Current PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ""))}
                    placeholder="Current PIN"
                    className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm tracking-widest text-slate-900 placeholder:text-slate-400 placeholder:tracking-normal outline-none focus:border-slate-900"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 block">
                  New PIN (4–6 digits)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={nextPin}
                  onChange={(e) => setNextPin(e.target.value.replace(/\D/g, ""))}
                  placeholder="Enter 4–6 digit PIN"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm tracking-widest text-slate-900 placeholder:text-slate-400 placeholder:tracking-normal outline-none focus:border-slate-900"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setPinTarget(null)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingPin}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-60"
                >
                  {isUpdatingPin && <Spinner size="sm" />}
                  <span>Save PIN</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Accounts;
