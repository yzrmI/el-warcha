import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';

function FullScreenLoader() {
  const { t } = useTranslation();

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center bg-brand-bg text-brand-primary p-6"
      role="status"
      aria-live="polite"
    >
      <div className="w-10 h-10 rounded-full border-4 border-brand-border border-t-brand-primary animate-spin mb-3" />
      <p className="text-sm font-medium text-brand-muted">{t('app.loading')}</p>
    </div>
  );
}

/**
 * Guards private routes. Redirects unauthenticated users to /login while
 * preserving their original destination (e.g., /invite/:token on Day 6).
 */
export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <FullScreenLoader />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

/**
 * Guards public-only auth routes (/login, /register) so signed-in users
 * are redirected straight to their dashboard or original target URL.
 */
export function PublicOnlyRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <FullScreenLoader />;
  }

  if (isAuthenticated) {
    const from = location.state?.from;
    const redirectPath =
      from?.pathname && from.pathname.startsWith('/') && !from.pathname.startsWith('//')
        ? `${from.pathname}${from.search || ''}`
        : '/dashboard';

    return <Navigate to={redirectPath} replace />;
  }

  return <Outlet />;
}
