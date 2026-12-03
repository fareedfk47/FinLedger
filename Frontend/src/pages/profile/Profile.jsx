import { useState, useEffect } from "react";
import { useSelector, useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import { clearUser } from "../../store/authSlice";
import { clearAccounts } from "../../store/accountsSlice";
import { logout } from "../../services/authService";
import { getMyAuditLogs } from "../../services/transactionService";
import { getInitials, formatDate, getAuditActionLabel } from "../../utils/formatters";
import Spinner from "../../components/ui/Spinner";
import { useToast } from "../../components/ui/useToast";

function Profile() {
  const user = useSelector((state) => state.auth.user);
  const accounts = useSelector((state) => state.accounts.accounts) || [];
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { ToastComponent } = useToast();

  const [auditLogs, setAuditLogs] = useState([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  useEffect(() => {
    async function loadLogs() {
      setIsLoadingLogs(true);
      try {
        const data = await getMyAuditLogs(1, 10);
        if (data.auditLogs) {
          setAuditLogs(data.auditLogs);
        }
      } catch {
        // Silently handled
      } finally {
        setIsLoadingLogs(false);
      }
    }

    loadLogs();
  }, []);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } catch {
      // Proceed to clear state even if logout request fails
    } finally {
      dispatch(clearUser());
      dispatch(clearAccounts());
      navigate("/login", { replace: true });
    }
  };

  const initials = getInitials(user?.name || "Client User");

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      {ToastComponent}

      <div>
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">
          Profile
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Account details and recent security activity
        </p>
      </div>

      {/* Identity Card */}
      <section className="bg-white rounded-xl p-5 border border-slate-200 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-full bg-slate-900 text-white flex items-center justify-center font-semibold text-base shrink-0">
            {initials}
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 truncate">
              {user?.name || "FinLedger User"}
            </h2>
            <p className="text-xs text-slate-500 font-mono truncate">
              {user?.email || "user@finledger.com"}
            </p>
          </div>
        </div>

        <span className="text-xs font-medium text-slate-600 shrink-0">
          {accounts.length} {accounts.length === 1 ? "account" : "accounts"}
        </span>
      </section>

      {/* Recent Audit Logs */}
      <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-xs font-semibold text-slate-900 uppercase tracking-wider">
            Activity log
          </h2>
          <span className="text-[11px] text-slate-400">Recent events</span>
        </div>

        <div className="divide-y divide-slate-100">
          {isLoadingLogs ? (
            <div className="py-8 flex justify-center">
              <Spinner size="sm" />
            </div>
          ) : auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              No recent activity recorded.
            </p>
          ) : (
            auditLogs.map((log) => (
              <div
                key={log._id}
                className="px-5 py-3 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <span className="text-xs font-medium text-slate-900 block">
                    {getAuditActionLabel(log.action)}
                  </span>
                  <span className="text-[11px] text-slate-500 block truncate">
                    {log.description || "Activity recorded"}
                  </span>
                </div>
                <span className="text-[11px] text-slate-400 font-mono shrink-0">
                  {formatDate(log.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Sign Out */}
      <section className="bg-white rounded-xl p-5 border border-slate-200 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Sign out</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            End your current session on this browser.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowLogoutConfirm(true)}
          className="px-3.5 py-2 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 text-xs font-medium transition-colors shrink-0"
        >
          Sign out
        </button>
      </section>

      {/* Confirmation Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-lg border border-slate-200">
            <h3 className="text-base font-semibold text-slate-900">
              Sign out of FinLedger?
            </h3>
            <p className="text-xs text-slate-500 mt-1 mb-5">
              You will need to sign in again to access your accounts.
            </p>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLogout}
                disabled={isLoggingOut}
                className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 flex items-center gap-1.5"
              >
                {isLoggingOut && <Spinner size="sm" />}
                <span>{isLoggingOut ? "Signing out..." : "Sign out"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Profile;
