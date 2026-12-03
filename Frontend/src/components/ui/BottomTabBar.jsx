import { NavLink } from "react-router-dom";

const tabs = [
  { to: "/dashboard", icon: "home", label: "Home" },
  { to: "/accounts", icon: "account_balance_wallet", label: "Accounts" },
  { to: "/transfer", icon: "sync_alt", label: "Transfer" },
  { to: "/ledger", icon: "receipt_long", label: "Ledger" },
  { to: "/profile", icon: "person", label: "Profile" },
];

function BottomTabBar() {
  return (
    <nav className="md:hidden fixed bottom-0 w-full z-50 bg-white border-t border-slate-200 pb-safe">
      <div className="flex items-stretch h-14">
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center flex-1 gap-0.5 transition-colors ${
                isActive ? "text-slate-900" : "text-slate-400 hover:text-slate-700"
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span
                  className="material-symbols-outlined text-[20px]"
                  style={{
                    fontVariationSettings: isActive
                      ? "'FILL' 1, 'wght' 500"
                      : "'FILL' 0, 'wght' 400",
                  }}
                >
                  {tab.icon}
                </span>
                <span className="text-[10px] font-medium leading-none">
                  {tab.label}
                </span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

export default BottomTabBar;
