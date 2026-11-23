import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

const ToastContext = createContext(null);

const TOAST_STYLES = {
  success: {
    container: 'border-l-4 border-status-success bg-white text-brand-text',
    icon: 'check_circle',
    iconColor: 'text-status-success',
  },
  error: {
    container: 'border-l-4 border-status-danger bg-white text-brand-text',
    icon: 'error',
    iconColor: 'text-status-danger',
  },
  warning: {
    container: 'border-l-4 border-status-warning bg-white text-brand-text',
    icon: 'warning',
    iconColor: 'text-status-warning',
  },
  info: {
    container: 'border-l-4 border-brand-accent bg-white text-brand-text',
    icon: 'info',
    iconColor: 'text-brand-accent',
  },
};

export function ToastProvider({ children }) {
  const { t } = useTranslation();
  const [toasts, setToasts] = useState([]);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    (message, type = 'info', duration = 4000) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev, { id, message, type }]);

      if (duration > 0) {
        window.setTimeout(() => {
          dismissToast(id);
        }, duration);
      }

      return id;
    },
    [dismissToast]
  );

  const value = useMemo(
    () => ({
      addToast,
      dismissToast,
      showSuccess: (msg, duration) => addToast(msg, 'success', duration),
      showError: (msg, duration) => addToast(msg, 'error', duration),
      showWarning: (msg, duration) => addToast(msg, 'warning', duration),
      showInfo: (msg, duration) => addToast(msg, 'info', duration),
    }),
    [addToast, dismissToast]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Floating toast container (bottom-right on desktop, full-width bottom on mobile) */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed bottom-4 right-4 left-4 sm:left-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none"
      >
        {toasts.map((toast) => {
          const style = TOAST_STYLES[toast.type] || TOAST_STYLES.info;
          return (
            <div
              key={toast.id}
              role={toast.type === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-lg shadow-lg border border-brand-border ${style.container}`}
            >
              <span
                className={`material-icons text-xl shrink-0 mt-0.5 ${style.iconColor}`}
                aria-hidden="true"
              >
                {style.icon}
              </span>
              <p className="text-sm font-medium flex-1 leading-snug">
                {toast.message}
              </p>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label={t('common.close')}
                className="text-brand-muted hover:text-brand-text rounded p-0.5 transition-colors"
              >
                <span className="material-icons text-lg" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
