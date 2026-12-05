import { useSelector } from "react-redux";
import { Link, NavLink } from "react-router-dom";
import { getInitials } from "../../utils/formatters";

const navLinks = [
  { to: "/dashboard", label: "Overview" },
  { to: "/accounts", label: "Accounts" },
  { to: "/transfer", label: "Transfer" },
  { to: "/transactions", label: "Transactions" },
  { to: "/ledger", label: "Ledger" },
];

function TopBar() {
  const user = useSelector((state) => state.auth.user);
  const initials = getInitials(user?.name || "");

  return (
    <header className="sticky top-0 w-full z-50 bg-white border-b border-slate-200 pt-safe">
      <div className="max-w-5xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-6">
        <div className="flex items-center gap-8">
          <Link to="/dashboard" className="flex items-center gap-2 shrink-0">
            <div className="w-7 h-7 rounded-md bg-slate-900 flex items-center justify-center text-white">
              <span className="material-symbols-outlined text-[16px]">
                account_balance
              </span>
            </div>
            <span className="text-sm font-semibold text-slate-900 tracking-tight">
              FinLedger
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-slate-100 text-slate-900 font-semibold"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>

        <Link
          to="/profile"
          className="flex items-center gap-2.5 text-xs text-slate-700 hover:text-slate-900"
        >
          <span className="hidden sm:inline font-medium truncate max-w-[140px]">
            {user?.name || "Account"}
          </span>
          <div className="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center shrink-0">
            <span className="text-xs font-semibold text-white">{initials}</span>
          </div>
        </Link>
      </div>
    </header>
  );
}

export default TopBar;
