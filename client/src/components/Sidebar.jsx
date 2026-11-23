import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

const NAV_ITEMS = [
  { to: '/dashboard', icon: 'dashboard', labelKey: 'nav.dashboard' },
  { to: '/projects', icon: 'folder_copy', labelKey: 'nav.projects' },
  { to: '/notifications', icon: 'notifications', labelKey: 'nav.notifications' },
  { to: '/profile', icon: 'person', labelKey: 'nav.profile' },
];

export default function Sidebar({ isOpen, onClose }) {
  const { t } = useTranslation();

  const renderNavLinks = () => (
    <nav className="flex-1 px-3 py-4 space-y-1" aria-label={t('app.name')}>
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          onClick={onClose}
          className={({ isActive }) =>
            `flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
              isActive
                ? 'bg-brand-primary text-white shadow-sm'
                : 'text-brand-text hover:bg-brand-bg hover:text-brand-primary'
            }`
          }
        >
          <span className="material-icons text-xl" aria-hidden="true">
            {item.icon}
          </span>
          <span>{t(item.labelKey)}</span>
        </NavLink>
      ))}
    </nav>
  );

  const brandHeader = (
    <div className="h-16 px-5 flex items-center justify-between border-b border-brand-border shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-9 h-9 rounded-lg bg-brand-primary text-white flex items-center justify-center shrink-0">
          <span className="material-icons text-xl" aria-hidden="true">
            workspaces
          </span>
        </div>
        <div className="min-w-0">
          <p className="text-base font-bold text-brand-primary leading-tight truncate">
            {t('app.name')}
          </p>
          <p className="text-xs text-brand-muted truncate">{t('app.tagline')}</p>
        </div>
      </div>

      {/* Close button visible only in mobile drawer */}
      <button
        type="button"
        onClick={onClose}
        aria-label={t('nav.close_menu')}
        className="lg:hidden p-1.5 rounded-lg text-brand-muted hover:text-brand-text hover:bg-brand-bg transition-colors"
      >
        <span className="material-icons text-xl" aria-hidden="true">
          close
        </span>
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-brand-surface border-r border-brand-border z-30">
        {brandHeader}
        {renderNavLinks()}
      </aside>

      {/* Mobile collapsible drawer + backdrop */}
      {isOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50 transition-opacity"
            onClick={onClose}
            aria-hidden="true"
          />
          <aside className="relative flex flex-col w-72 max-w-[80vw] bg-brand-surface shadow-xl z-50">
            {brandHeader}
            {renderNavLinks()}
          </aside>
        </div>
      )}
    </>
  );
}
