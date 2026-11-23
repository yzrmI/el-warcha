import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { getApiErrorMessage } from '../api/client';

export default function RegisterPage() {
  const { t } = useTranslation();
  const { register } = useAuth();
  const { language, setLanguage, toggleLanguage } = useLanguage();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState(language);
  const [gdprConsent, setGdprConsent] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  function validate() {
    const errors = {};
    if (!fullName.trim()) {
      errors.full_name = t('auth.validation.full_name_required');
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = t('auth.validation.email_required');
    }
    if (password.length < 8) {
      errors.password = t('auth.validation.password_min');
    }
    if (!gdprConsent) {
      errors.gdpr_consent = t('auth.validation.gdpr_required');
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
      await register({
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        preferred_language: preferredLanguage,
        gdpr_consent: gdprConsent,
      });

      if (preferredLanguage !== language) {
        await setLanguage(preferredLanguage);
      }

      showSuccess(t('auth.register_success'));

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

        {/* Registration card */}
        <div className="bg-brand-surface border border-brand-border rounded-xl shadow-sm p-6 sm:p-8">
          <h2 className="text-2xl font-bold text-brand-text">
            {t('auth.register_title')}
          </h2>
          <p className="mt-1 text-sm text-brand-muted">
            {t('auth.register_subtitle')}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label
                htmlFor="register-full-name"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('auth.full_name')}
              </label>
              <input
                id="register-full-name"
                type="text"
                autoComplete="name"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (fieldErrors.full_name) {
                    setFieldErrors((prev) => ({ ...prev, full_name: undefined }));
                  }
                }}
                placeholder={t('auth.full_name_placeholder')}
                aria-invalid={Boolean(fieldErrors.full_name)}
                className={`w-full px-3.5 py-2.5 rounded-lg border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent ${
                  fieldErrors.full_name ? 'border-status-danger' : 'border-brand-border'
                }`}
              />
              {fieldErrors.full_name && (
                <p className="mt-1 text-xs text-status-danger" role="alert">
                  {fieldErrors.full_name}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="register-email"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('auth.email')}
              </label>
              <input
                id="register-email"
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
              <label
                htmlFor="register-password"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('auth.password')}
              </label>
              <input
                id="register-password"
                type="password"
                autoComplete="new-password"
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

            <div>
              <label
                htmlFor="register-language"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('auth.preferred_language')}
              </label>
              <select
                id="register-language"
                value={preferredLanguage}
                onChange={(e) => setPreferredLanguage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-brand-border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
              >
                <option value="fr">Français</option>
                <option value="en">English</option>
              </select>
            </div>

            <div>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  id="register-gdpr"
                  type="checkbox"
                  checked={gdprConsent}
                  onChange={(e) => {
                    setGdprConsent(e.target.checked);
                    if (fieldErrors.gdpr_consent) {
                      setFieldErrors((prev) => ({ ...prev, gdpr_consent: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.gdpr_consent)}
                  className="mt-0.5 h-4 w-4 rounded border-brand-border text-brand-primary focus:ring-brand-accent"
                />
                <span className="text-xs text-brand-muted leading-relaxed">
                  {t('auth.gdpr_consent')}
                </span>
              </label>
              {fieldErrors.gdpr_consent && (
                <p className="mt-1 text-xs text-status-danger" role="alert">
                  {fieldErrors.gdpr_consent}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <span className="material-icons text-lg" aria-hidden="true">
                person_add
              </span>
              <span>
                {submitting ? t('auth.submitting') : t('auth.register_button')}
              </span>
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-brand-muted">
            {t('auth.have_account')}{' '}
            <Link
              to="/login"
              state={location.state}
              className="font-semibold text-brand-accent hover:text-brand-primary transition-colors"
            >
              {t('auth.login_link')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
