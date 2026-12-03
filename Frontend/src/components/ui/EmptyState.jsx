/**
 * EmptyState — shown when a list has no items.
 * Props:
 *   icon: string — Material Symbol name
 *   title: string
 *   message: string
 *   action: { label, onClick } (optional)
 */
function EmptyState({ icon = "inbox", title, message, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
      <div className="w-11 h-11 rounded-lg bg-slate-100 flex items-center justify-center mb-3">
        <span className="material-symbols-outlined text-[22px] text-slate-500">
          {icon}
        </span>
      </div>

      {title && (
        <h3 className="text-sm font-semibold text-slate-900 mb-1">{title}</h3>
      )}

      {message && (
        <p className="text-xs text-slate-500 max-w-xs">{message}</p>
      )}

      {action && (
        <button
          onClick={action.onClick}
          className="mt-4 px-3.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}

export default EmptyState;
