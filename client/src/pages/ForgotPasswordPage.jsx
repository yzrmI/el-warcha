import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';

export default function ForgotPasswordPage() {
  const { t } = useTranslation();
  const { language, toggleLanguage } = useLanguage();
  const { showError } = useToast();

  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailError(t('auth.validation.email_required'));
      return;
    }

    setEmailError('');
    setSubmitting(true);
    try {
      await apiClient.post('/auth/forgot-password', { email: trimmed });
      setSubmitted(true);
    } catch (err) {
      showError(getApiErrorMessage(err, t));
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
            {t('auth.forgot_password_title')}
          </h2>
          <p className="mt-1 text-sm text-brand-muted">
            {t('auth.forgot_password_subtitle')}
          </p>

          {submitted ? (
            <div className="mt-6 rounded-xl bg-green-50 border border-green-200 p-4 text-sm text-status-success flex items-start gap-2.5">
              <span className="material-icons text-lg shrink-0 mt-0.5" aria-hidden="true">
                mark_email_read
              </span>
              <span>{t('auth.reset_email_sent')}</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="forgot-email"
                  className="block text-sm font-medium text-brand-text mb-1"
                >
                  {t('auth.email')}
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  autoComplete="email"
                  autoFocus
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError('');
                  }}
                  placeholder={t('auth.email_placeholder')}
                  aria-invalid={Boolean(emailError)}
                  className={`w-full px-3.5 py-2.5 rounded-lg border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent ${
                    emailError ? 'border-status-danger' : 'border-brand-border'
                  }`}
                />
                {emailError && (
                  <p className="mt-1 text-xs text-status-danger" role="alert">
                    {emailError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span className="material-icons text-lg" aria-hidden="true">
                  send
                </span>
                <span>
                  {submitting ? t('auth.submitting') : t('auth.send_reset_link')}
                </span>
              </button>
            </form>
          )}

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
