import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';

export default function ResetPasswordPage() {
  const { t } = useTranslation();
  const { language, toggleLanguage } = useLanguage();
  const { showSuccess, showError } = useToast();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setFieldError('');

    if (!token) {
      setFieldError(t('auth.reset_token_missing'));
      return;
    }
    if (password.length < 8) {
      setFieldError(t('auth.validation.password_min'));
      return;
    }
    if (password !== confirmPassword) {
      setFieldError(t('auth.passwords_mismatch'));
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post('/auth/reset-password', { token, password });
      showSuccess(t('auth.password_reset_success'));
      navigate('/login', { replace: true });
    } catch (err) {
      const msg = getApiErrorMessage(err, t);
      setFieldError(msg);
      showError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-brand-bg flex flex-col justify-center py-10 px-4 sm:px-6">
      <div className="max-w-md w-full mx-auto">
        {/* Top bar */}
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

        {/* Card */}
        <div className="bg-brand-surface border border-brand-border rounded-xl shadow-sm p-6 sm:p-8">
          <h2 className="text-2xl font-bold text-brand-text">
            {t('auth.reset_password_title')}
          </h2>
          <p className="mt-1 text-sm text-brand-muted">
            {t('auth.reset_password_subtitle')}
          </p>

          {!token && (
            <div className="mt-5 rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs sm:text-sm text-status-danger">
              {t('auth.reset_token_missing')}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            {fieldError && (
              <p
                className="text-xs sm:text-sm text-status-danger bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
                role="alert"
              >
                {fieldError}
              </p>
            )}

            <div>
              <label
                htmlFor="reset-password"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('auth.new_password')}
              </label>
              <input
                id="reset-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t('auth.password_placeholder')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-brand-border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
              />
            </div>

            <div>
              <label
                htmlFor="reset-confirm-password"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('auth.confirm_password')}
              </label>
              <input
                id="reset-confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t('auth.confirm_password_placeholder')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-brand-border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !token}
              className="w-full py-2.5 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span className="material-icons text-lg" aria-hidden="true">
                lock_reset
              </span>
              <span>
                {submitting ? t('auth.submitting') : t('auth.update_password')}
              </span>
            </button>
          </form>

          <p className="mt-6 text-center text-sm">
            <Link
              to="/login"
              className="font-semibold text-brand-accent hover:text-brand-primary transition-colors inline-flex items-center gap-1"
            >
              <span className="material-icons text-base" aria-hidden="true">
                arrow_back
              </span>
              <span>{t('auth.back_to_login')}</span>
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
