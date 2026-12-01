import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../api/client';

export default function LoginPage() {
  const { t } = useTranslation();
  const { login } = useAuth();
  const { language, toggleLanguage } = useLanguage();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  function validate() {
    const errors = {};
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = t('auth.validation.email_required');
    }
    if (!password) {
      errors.password = t('auth.validation.password_min');
    }
    return errors;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      await login({ email: email.trim(), password });
      showSuccess(t('auth.login_success'));

      const from = location.state?.from;
      const target =
        from?.pathname && from.pathname.startsWith('/') && !from.pathname.startsWith('//')
          ? `${from.pathname}${from.search || ''}`
          : '/dashboard';

      navigate(target, { replace: true });
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto">
        {/* Top bar: brand + language switch */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-lg bg-brand-primary text-white flex items-center justify-center">
              <span className="material-icons text-2xl" aria-hidden="true">
                workspaces
              </span>
            </div>
            <div>
              <h1 className="text-xl font-bold text-brand-primary leading-tight">
                {t('app.name')}
              </h1>
              <p className="text-xs text-brand-muted">{t('app.tagline')}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t('nav.switch_language')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-surface border border-brand-border text-xs font-semibold text-brand-text hover:bg-slate-50 transition-colors"
          >
            <span className="material-icons text-base text-brand-primary" aria-hidden="true">
              translate
            </span>
            <span>{language.toUpperCase()}</span>
          </button>
        </div>

        {/* Form card */}
        <div className="bg-brand-surface border border-brand-border rounded-xl shadow-sm p-6 sm:p-8">
          <h2 className="text-2xl font-bold text-brand-text">
            {t('auth.login_title')}
          </h2>
          <p className="mt-1 text-sm text-brand-muted">
            {t('auth.login_subtitle')}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('auth.email')}
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: undefined }));
                  }
                }}
                placeholder={t('auth.email_placeholder')}
                aria-invalid={Boolean(fieldErrors.email)}
                className={`w-full px-3.5 py-2.5 rounded-lg border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent ${
                  fieldErrors.email ? 'border-status-danger' : 'border-brand-border'
                }`}
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-status-danger" role="alert">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="login-password"
                  className="block text-sm font-medium text-brand-text"
                >
                  {t('auth.password')}
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-brand-accent hover:text-brand-primary transition-colors"
                >
                  {t('auth.forgot_password_link')}
                </Link>
              </div>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                placeholder={t('auth.password_placeholder')}
                aria-invalid={Boolean(fieldErrors.password)}
                className={`w-full px-3.5 py-2.5 rounded-lg border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent ${
                  fieldErrors.password ? 'border-status-danger' : 'border-brand-border'
                }`}
              />
              {fieldErrors.password && (
                <p className="mt-1 text-xs text-status-danger" role="alert">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span className="material-icons text-lg" aria-hidden="true">
                login
              </span>
              <span>
                {submitting ? t('auth.submitting') : t('auth.login_button')}
              </span>
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-brand-muted">
            {t('auth.no_account')}{' '}
            <Link
              to="/register"
              state={location.state}
              className="font-semibold text-brand-accent hover:text-brand-primary transition-colors"
            >
              {t('auth.create_account_link')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
