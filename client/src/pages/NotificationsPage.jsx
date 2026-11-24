import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../utils/formatters';
import {
  NOTIFICATIONS_UPDATED_EVENT,
  getNotificationTypeMeta,
} from '../components/NotificationDropdown';

export default function NotificationsPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { showSuccess, showError } = useToast();

  const [filter, setFilter] = useState('all'); // 'all' | 'unread'
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [markingId, setMarkingId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = filter === 'unread' ? { unread_only: true } : {};
      const { data } = await apiClient.get('/notifications', { params });
      setNotifications(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(getApiErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [filter, t]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const unreadItems = notifications.filter((item) => !item.is_read);

  async function handleMarkAsRead(notificationId) {
    setMarkingId(notificationId);
    try {
      await apiClient.patch(`/notifications/${notificationId}/read`);
      if (filter === 'unread') {
        setNotifications((prev) => prev.filter((item) => item.id !== notificationId));
      } else {
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === notificationId ? { ...item, is_read: true } : item
          )
        );
      }
      showSuccess(t('notifications.marked_read_success'));
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setMarkingId(null);
    }
  }

  async function handleMarkAllAsRead() {
    if (unreadItems.length === 0) return;
    setMarkingAll(true);
    try {
      await Promise.all(
        unreadItems.map((item) =>
          apiClient.patch(`/notifications/${item.id}/read`)
        )
      );

      if (filter === 'unread') {
        setNotifications([]);
      } else {
        setNotifications((prev) =>
          prev.map((item) => ({ ...item, is_read: true }))
        );
      }

      showSuccess(t('notifications.marked_all_read_success'));
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
    } catch (err) {
      showError(getApiErrorMessage(err, t));
      await loadNotifications();
    } finally {
      setMarkingAll(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-brand-text">
            {t('notifications.title')}
          </h1>
          <p className="text-sm text-brand-muted mt-1">
            {t('notifications.subtitle')}
          </p>
        </div>

        {unreadItems.length > 0 && (
          <button
            type="button"
            onClick={handleMarkAllAsRead}
            disabled={markingAll}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-brand-border bg-brand-surface hover:bg-brand-bg disabled:opacity-60 text-xs font-semibold text-brand-primary transition-colors self-start sm:self-auto"
          >
            <span className="material-icons text-base" aria-hidden="true">
              done_all
            </span>
            <span>
              {markingAll
                ? t('notifications.marking')
                : t('notifications.mark_all_read')}
            </span>
          </button>
        )}
      </div>

      {/* Filter Tabs: All vs Unread */}
      <div
        role="tablist"
        aria-label={t('notifications.title')}
        className="inline-flex items-center gap-1 p-1 rounded-xl bg-brand-surface border border-brand-border shadow-sm"
      >
        {[
          { id: 'all', label: t('notifications.filter_all') },
          { id: 'unread', label: t('notifications.filter_unread') },
        ].map((tab) => {
          const isActive = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setFilter(tab.id)}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                isActive
                  ? 'bg-brand-primary text-white shadow-sm'
                  : 'text-brand-muted hover:text-brand-text'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3 animate-pulse" role="status" aria-live="polite">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-24 bg-brand-surface border border-brand-border rounded-xl"
            />
          ))}
        </div>
      ) : error ? (
        <div className="bg-brand-surface border border-red-200 rounded-xl p-6 text-center">
          <span
            className="material-icons text-4xl text-status-danger mb-2"
            aria-hidden="true"
          >
            error_outline
          </span>
          <p className="text-sm font-medium text-brand-text">{error}</p>
          <button
            type="button"
            onClick={loadNotifications}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary text-white text-sm font-semibold hover:bg-brand-primary-hover transition-colors"
          >
            <span className="material-icons text-base" aria-hidden="true">
              refresh
            </span>
            <span>{t('common.retry')}</span>
          </button>
        </div>
      ) : notifications.length === 0 ? (
        <div className="bg-brand-surface border border-brand-border rounded-xl p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto mb-3">
            <span className="material-icons text-3xl" aria-hidden="true">
              {filter === 'unread' ? 'mark_email_read' : 'notifications_none'}
            </span>
          </div>
          <h2 className="text-base font-bold text-brand-text">
            {filter === 'unread'
              ? t('notifications.empty_unread_title')
              : t('notifications.empty_all_title')}
          </h2>
          <p className="text-sm text-brand-muted mt-1 max-w-md mx-auto">
            {filter === 'unread'
              ? t('notifications.empty_unread_description')
              : t('notifications.empty_all_description')}
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {notifications.map((item) => {
            const meta = getNotificationTypeMeta(item.type);
            const isMarking = markingId === item.id;

            return (
              <li
                key={item.id}
                className={`rounded-xl border p-4 sm:p-5 shadow-sm transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                  item.is_read
                    ? 'bg-brand-surface border-brand-border'
                    : 'bg-blue-50/40 border-brand-accent/50'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.colorClass}`}
                  >
                    <span className="material-icons text-xl" aria-hidden="true">
                      {meta.icon}
                    </span>
                  </div>

                  <div className="min-w-0 space-y-1 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-brand-bg border border-brand-border text-brand-muted">
                        {t(`notifications.types.${item.type}`)}
                      </span>
                      {!item.is_read && (
                        <span className="w-2 h-2 rounded-full bg-brand-accent" />
                      )}
                      <span className="text-xs text-brand-muted">
                        {formatDate(item.created_at, language, true)}
                      </span>
                    </div>

                    <h2
                      className={`text-sm sm:text-base break-words ${
                        item.is_read
                          ? 'font-semibold text-brand-text'
                          : 'font-bold text-brand-text'
                      }`}
                    >
                      {item.title}
                    </h2>

                    <p className="text-sm text-brand-muted leading-relaxed">
                      {item.message}
                    </p>
                  </div>
                </div>

                {!item.is_read && (
                  <button
                    type="button"
                    disabled={isMarking || markingAll}
                    onClick={() => handleMarkAsRead(item.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-brand-border bg-white hover:bg-brand-bg disabled:opacity-60 text-xs font-semibold text-brand-primary shrink-0 self-end sm:self-center transition-colors"
                  >
                    <span className="material-icons text-base" aria-hidden="true">
                      check
                    </span>
                    <span>
                      {isMarking
                        ? t('notifications.marking')
                        : t('notifications.mark_as_read')}
                    </span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
