import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';

function getInitials(fullName) {
  if (!fullName) return '?';
  const parts = fullName.trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function Navbar({ onOpenMenu }) {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const { language, toggleLanguage } = useLanguage();
  const { showInfo } = useToast();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    showInfo(t('auth.logout_success'));
    navigate('/login', { replace: true });
  }

  return (
    <header className="sticky top-0 z-20 h-16 bg-brand-surface border-b border-brand-border px-4 sm:px-6 flex items-center justify-between gap-3">
      {/* Left: mobile menu trigger + compact mobile brand */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label={t('nav.open_menu')}
          className="lg:hidden p-2 -ml-2 rounded-lg text-brand-text hover:bg-brand-bg transition-colors"
        >
          <span className="material-icons text-2xl" aria-hidden="true">
            menu
          </span>
        </button>

        <Link
          to="/dashboard"
          className="lg:hidden flex items-center gap-2 font-bold text-brand-primary truncate"
        >
          <span className="material-icons text-xl" aria-hidden="true">
            workspaces
          </span>
          <span className="truncate">{t('app.name')}</span>
        </Link>
      </div>

      {/* Right: language switcher, notifications shortcut, profile & logout */}
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={toggleLanguage}
          aria-label={t('nav.switch_language')}
          title={t('nav.switch_language')}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-brand-border text-xs font-semibold text-brand-text hover:bg-brand-bg transition-colors"
        >
          <span className="material-icons text-base text-brand-primary" aria-hidden="true">
            translate
          </span>
          <span>{language.toUpperCase()}</span>
        </button>

        <Link
          to="/notifications"
          aria-label={t('nav.notifications')}
          title={t('nav.notifications')}
          className="p-2 rounded-lg text-brand-muted hover:text-brand-primary hover:bg-brand-bg transition-colors"
        >
          <span className="material-icons text-xl" aria-hidden="true">
            notifications_none
          </span>
        </Link>

        <Link
          to="/profile"
          className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-lg hover:bg-brand-bg transition-colors"
        >
          {user?.avatar_url ? (
            <img
              src={user.avatar_url}
              alt={user.full_name}
              className="w-8 h-8 rounded-full object-cover border border-brand-border"
            />
          ) : (
            <div className="w-8 h-8 rounded-full bg-brand-accent text-white text-xs font-semibold flex items-center justify-center">
              {getInitials(user?.full_name)}
            </div>
          )}
          <span className="hidden sm:inline text-sm font-medium text-brand-text max-w-[140px] truncate">
            {user?.full_name}
          </span>
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          aria-label={t('nav.logout')}
          title={t('nav.logout')}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-medium text-brand-muted hover:text-status-danger hover:bg-red-50 transition-colors"
        >
          <span className="material-icons text-xl" aria-hidden="true">
            logout
          </span>
          <span className="hidden md:inline">{t('nav.logout')}</span>
        </button>
      </div>
    </header>
  );
}
