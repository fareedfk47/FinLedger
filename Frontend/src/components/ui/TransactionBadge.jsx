/**
 * TransactionBadge — renders transaction type with credit/debit color coding.
 * type: "deposit" | "withdraw" | "transfer"
 * ledgerType: "credit" | "debit" (for ledger entries)
 */
function TransactionBadge({ type, ledgerType }) {
  // For ledger entries (credit/debit)
  if (ledgerType) {
    const ledgerStyles = {
      credit:
        "bg-emerald-50 text-emerald-700 border border-emerald-200",
      debit:
        "bg-red-50 text-red-700 border border-red-200",
    };
    const ledgerLabels = { credit: "Credit", debit: "Debit" };
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${ledgerStyles[ledgerType] || ledgerStyles.debit}`}
      >
        {ledgerLabels[ledgerType] || ledgerType}
      </span>
    );
  }

  // For transaction types
  const styles = {
    deposit: "bg-emerald-50 text-emerald-700 border border-emerald-200",
    withdraw: "bg-red-50 text-red-700 border border-red-200",
    transfer: "bg-slate-100 text-slate-700 border border-slate-200",
  };

  const labels = {
    deposit: "Deposit",
    withdraw: "Withdrawal",
    transfer: "Transfer",
  };

  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${styles[type] || styles.transfer}`}
    >
      {labels[type] || type}
    </span>
  );
}

export default TransactionBadge;
