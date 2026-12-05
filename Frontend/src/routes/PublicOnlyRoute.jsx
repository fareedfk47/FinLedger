import { useSelector } from "react-redux";
import { Navigate, Outlet } from "react-router-dom";

/**
 * PublicOnlyRoute — renders /login and /register immediately without blocking
 * on server wake-up; redirects to /dashboard if authenticated.
 */
function PublicOnlyRoute() {
  const { isAuthenticated } = useSelector((state) => state.auth);

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

export default PublicOnlyRoute;
