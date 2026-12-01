import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { useRealtime } from '../hooks/useRealtime';
import { formatDate } from '../utils/formatters';

export const NOTIFICATIONS_UPDATED_EVENT = 'elwarcha:notifications-updated';

const TYPE_META = {
  INVITATION: {
    icon: 'mail',
    colorClass: 'bg-brand-primary/10 text-brand-primary',
  },
  TASK_ASSIGNED: {
    icon: 'assignment_ind',
    colorClass: 'bg-blue-50 text-brand-accent',
  },
  SUBMISSION_CREATED: {
    icon: 'upload_file',
    colorClass: 'bg-amber-50 text-status-warning',
  },
  SUBMISSION_ACCEPTED: {
    icon: 'check_circle',
    colorClass: 'bg-green-50 text-status-success',
  },
  SUBMISSION_REJECTED: {
    icon: 'cancel',
    colorClass: 'bg-red-50 text-status-danger',
  },
};

export function getNotificationTypeMeta(type) {
  return (
    TYPE_META[type] || {
      icon: 'notifications',
      colorClass: 'bg-slate-100 text-brand-muted',
    }
  );
}

export default function NotificationDropdown() {
  const { t } = useTranslation();
  const { token } = useAuth();
  const { language } = useLanguage();
  const { showError } = useToast();
  const location = useLocation();

  const containerRef = useRef(null);
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [markingId, setMarkingId] = useState(null);

  const loadNotifications = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data } = await apiClient.get('/notifications');
      setNotifications(Array.isArray(data) ? data : []);
    } catch {
      // Keep badge silent on background polling failures
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // Load notifications on mount, route changes, and cross-page updates
  useEffect(() => {
    loadNotifications(true);
  }, [loadNotifications, location.pathname]);

  useEffect(() => {
    function handleSyncEvent() {
      loadNotifications(true);
    }
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSyncEvent);
    return () => {
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSyncEvent);
    };
  }, [loadNotifications]);

  // Live SSE notification subscription
  useRealtime({
    token,
    onNotification: (incoming) => {
      if (!incoming?.id) return;
      setNotifications((prev) => [
        incoming,
        ...prev.filter((item) => item.id !== incoming.id),
      ]);
    },
  });

  // Close dropdown on outside click or Escape key
  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  function handleToggle() {
    const next = !isOpen;
    setIsOpen(next);
    if (next) {
      loadNotifications(false);
    }
  }

  async function handleMarkRead(notificationId) {
    setMarkingId(notificationId);
    try {
      await apiClient.patch(`/notifications/${notificationId}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, is_read: true } : n))
      );
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setMarkingId(null);
    }
  }

  const unreadCount = notifications.filter((n) => !n.is_read).length;
  const recentNotifications = notifications.slice(0, 6);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label={
          unreadCount > 0
            ? t('notifications.unread_badge_label', { count: unreadCount })
            : t('nav.notifications')
        }
        title={t('nav.notifications')}
        className="relative p-2 rounded-lg text-brand-muted hover:text-brand-primary hover:bg-brand-bg transition-colors"
      >
        <span className="material-icons text-xl" aria-hidden="true">
          {unreadCount > 0 ? 'notifications_active' : 'notifications_none'}
        </span>

        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-status-danger text-white text-[10px] font-bold flex items-center justify-center leading-none">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="region"
          aria-label={t('notifications.title')}
          className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-16 sm:top-full sm:mt-2 sm:w-96 bg-brand-surface border border-brand-border rounded-xl shadow-xl z-40 overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-brand-border flex items-center justify-between gap-2 bg-brand-bg/60">
            <h2 className="text-sm font-bold text-brand-text">
              {t('notifications.title')}
            </h2>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-brand-primary/10 text-brand-primary">
                {t('notifications.unread_count', { count: unreadCount })}
              </span>
            )}
          </div>

          {/* Items */}
          <div className="max-h-80 overflow-y-auto divide-y divide-brand-border">
            {loading ? (
              <div className="p-4 space-y-3 animate-pulse">
                <div className="h-12 bg-slate-100 rounded-lg" />
                <div className="h-12 bg-slate-100 rounded-lg" />
              </div>
            ) : recentNotifications.length === 0 ? (
              <div className="p-6 text-center">
                <span
                  className="material-icons text-3xl text-brand-muted mb-1"
                  aria-hidden="true"
                >
                  notifications_off
                </span>
                <p className="text-xs font-medium text-brand-muted">
                  {t('notifications.empty_all_title')}
                </p>
              </div>
            ) : (
              recentNotifications.map((item) => {
                const meta = getNotificationTypeMeta(item.type);
                const isMarking = markingId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`px-4 py-3 flex items-start gap-3 transition-colors ${
                      item.is_read ? 'bg-brand-surface' : 'bg-blue-50/40'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${meta.colorClass}`}
                    >
                      <span className="material-icons text-base" aria-hidden="true">
                        {meta.icon}
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs leading-snug break-words ${
                            item.is_read
                              ? 'font-medium text-brand-text'
                              : 'font-bold text-brand-text'
                          }`}
                        >
                          {item.title}
                        </p>
                        {!item.is_read && (
                          <span
                            className="w-2 h-2 rounded-full bg-brand-accent shrink-0 mt-1"
                            aria-hidden="true"
                          />
                        )}
                      </div>

                      <p className="text-xs text-brand-muted line-clamp-2 mt-0.5">
                        {item.message}
                      </p>

                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-brand-muted">
                          {formatDate(item.created_at, language, true)}
                        </span>

                        {!item.is_read && (
                          <button
                            type="button"
                            disabled={isMarking}
                            onClick={() => handleMarkRead(item.id)}
                            className="text-[11px] font-semibold text-brand-accent hover:text-brand-primary disabled:opacity-60 transition-colors"
                          >
                            {isMarking
                              ? t('notifications.marking')
                              : t('notifications.mark_as_read')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer link to full Notifications page */}
          <div className="px-4 py-2.5 border-t border-brand-border bg-brand-bg/40 text-center">
            <Link
              to="/notifications"
              onClick={() => setIsOpen(false)}
              className="text-xs font-semibold text-brand-primary hover:text-brand-accent inline-flex items-center gap-1 transition-colors"
            >
              <span>{t('notifications.view_all')}</span>
              <span className="material-icons text-sm" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
