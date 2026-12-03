import { useState } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { setAccounts } from "../../store/accountsSlice";
import { getMyAccounts } from "../../services/accountService";
import { transfer } from "../../services/transactionService";
import { formatCurrency, maskAccountNumber } from "../../utils/formatters";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../components/ui/useToast";

function Transfer() {
  const accounts = useSelector((state) => state.accounts.accounts) || [];
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { showToast, ToastComponent } = useToast();

  const activeAccounts = accounts.filter((a) => a.status === "active");

  const [fromAccountNumber, setFromAccountNumber] = useState(
    activeAccounts[0]?.accountNumber || ""
  );
  const [toAccountNumber, setToAccountNumber] = useState("");
  const [confirmToAccountNumber, setConfirmToAccountNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [pin, setPin] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [successReceipt, setSuccessReceipt] = useState(null);

  const selectedSourceAccount = accounts.find(
    (a) => a.accountNumber === fromAccountNumber
  );

  const isMatching =
    toAccountNumber &&
    confirmToAccountNumber &&
    toAccountNumber === confirmToAccountNumber;

  const quickPillAmounts = [500, 1000, 2500, 5000, 10000];

  const handleTransfer = async (e) => {
    e.preventDefault();
    setFormError("");

    if (!fromAccountNumber) {
      setFormError("Please select a source account.");
      return;
    }
    if (!toAccountNumber || !confirmToAccountNumber) {
      setFormError("Please enter and confirm the destination account number.");
      return;
    }
    if (toAccountNumber !== confirmToAccountNumber) {
      setFormError("Account numbers do not match.");
      return;
    }
    if (fromAccountNumber === toAccountNumber) {
      setFormError("Source and destination accounts must be different.");
      return;
    }

    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      setFormError("Amount must be greater than zero.");
      return;
    }

    if (selectedSourceAccount && numAmount > selectedSourceAccount.balance) {
      setFormError(
        `Insufficient balance. Available balance is ${formatCurrency(
          selectedSourceAccount.balance
        )}.`
      );
      return;
    }

    if (!/^\d{4,6}$/.test(pin)) {
      setFormError("Please enter your 4 to 6 digit account PIN.");
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await transfer(
        fromAccountNumber,
        toAccountNumber.trim(),
        numAmount,
        description.trim(),
        pin
      );

      const accData = await getMyAccounts();
      if (accData.accounts) {
        dispatch(setAccounts(accData.accounts));
      }

      setSuccessReceipt({
        amount: numAmount,
        fromAccount: fromAccountNumber,
        toAccount: toAccountNumber,
        ref: res.transaction?._id,
      });

      showToast("Transfer completed.", "success");
      setAmount("");
      setToAccountNumber("");
      setConfirmToAccountNumber("");
      setDescription("");
      setPin("");
    } catch (err) {
      setFormError(
        err.response?.data?.message ||
          "Transfer failed. Please verify the recipient account and balance."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {ToastComponent}

      <div>
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
          Transfer money
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Send funds between your accounts or to another FinLedger account
        </p>
      </div>

      {formError && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
          {formError}
        </div>
      )}

      <form onSubmit={handleTransfer} className="space-y-4">
        {/* Source Account */}
        <section className="bg-white rounded-xl p-5 border border-slate-200 space-y-3">
          <span className="text-xs font-semibold text-slate-900 block">
            From account
          </span>

          {activeAccounts.length === 0 ? (
            <p className="text-xs text-red-600">
              You do not have any active accounts.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activeAccounts.map((acc) => {
                  const isSelected = acc.accountNumber === fromAccountNumber;
                  return (
                    <button
                      key={acc.accountNumber}
                      type="button"
                      onClick={() => setFromAccountNumber(acc.accountNumber)}
                      className={`flex items-center justify-between p-3 rounded-lg border text-left transition-colors ${
                        isSelected
                          ? "border-slate-900 bg-slate-50"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-slate-900 block">
                          {acc.accountType === "savings" ? "Savings" : "Current"}
                        </span>
                        <span className="text-[11px] text-slate-500 font-mono">
                          {maskAccountNumber(acc.accountNumber)}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-slate-900 tabular-nums">
                        {formatCurrency(acc.balance)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* Destination Account */}
        <section className="bg-white rounded-xl p-5 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-900">
              To account
            </span>
            {activeAccounts.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const other = activeAccounts.find(
                    (a) => a.accountNumber !== fromAccountNumber
                  );
                  if (other) {
                    setToAccountNumber(other.accountNumber);
                    setConfirmToAccountNumber(other.accountNumber);
                  }
                }}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
              >
                Use own account
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-xs text-slate-600 block">
                Account number
              </label>
              <input
                type="text"
                required
                value={toAccountNumber}
                onChange={(e) => setToAccountNumber(e.target.value.trim())}
                placeholder="12-digit account number"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-xs text-slate-600 block">
                  Confirm account number
                </label>
                {toAccountNumber && confirmToAccountNumber && (
                  <span
                    className={`text-[11px] font-medium ${
                      isMatching ? "text-emerald-700" : "text-red-600"
                    }`}
                  >
                    {isMatching ? "Matches" : "Mismatch"}
                  </span>
                )}
              </div>
              <input
                type="text"
                required
                value={confirmToAccountNumber}
                onChange={(e) => setConfirmToAccountNumber(e.target.value.trim())}
                placeholder="Re-enter account number"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>
          </div>
        </section>

        {/* Amount & Note */}
        <section className="bg-white rounded-xl p-5 border border-slate-200 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-900 block">
              Amount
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
              <label className="text-xs text-slate-600 block">
                Note (optional)
              </label>
              <input
                type="text"
                maxLength={200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. Rent, invoice, savings transfer"
                className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-600 block">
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

          {selectedSourceAccount?.pinSet === false && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs text-amber-900">
              <span>This account does not have a PIN yet.</span>
              <button
                type="button"
                onClick={() => navigate(`/accounts/${selectedSourceAccount.accountNumber}`)}
                className="font-semibold underline shrink-0"
              >
                Set PIN
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !isMatching || selectedSourceAccount?.pinSet === false}
            className="w-full h-10 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting && <Spinner size="sm" />}
            <span>{isSubmitting ? "Processing transfer..." : "Send transfer"}</span>
          </button>
        </section>
      </form>

      {/* Receipt Modal */}
      {successReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-lg border border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Transfer sent
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Funds have been transferred and recorded on your ledger.
            </p>

            <div className="my-4 p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Amount</span>
                <span className="font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(successReceipt.amount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">From</span>
                <span className="font-mono text-slate-900">
                  {maskAccountNumber(successReceipt.fromAccount)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">To</span>
                <span className="font-mono text-slate-900">
                  {maskAccountNumber(successReceipt.toAccount)}
                </span>
              </div>
              {successReceipt.ref && (
                <div className="flex justify-between">
                  <span className="text-slate-500">Reference</span>
                  <span className="font-mono text-[11px] text-slate-700 truncate max-w-[160px]">
                    {successReceipt.ref}
                  </span>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setSuccessReceipt(null)}
                className="flex-1 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
              >
                Done
              </button>
              <button
                onClick={() => navigate("/ledger")}
                className="flex-1 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
              >
                View ledger
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Transfer;
