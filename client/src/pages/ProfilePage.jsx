import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { formatDate } from '../utils/formatters';

function getInitials(fullName) {
  if (!fullName) return '?';
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function isValidHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function ProfilePage() {
  const { t } = useTranslation();
  const { user, updateUserState, logout } = useAuth();
  const { language } = useLanguage();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();

  // Profile form state
  const [fullName, setFullName] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [preferredLanguage, setPreferredLanguage] = useState('fr');
  const [avatarPreviewError, setAvatarPreviewError] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // GDPR deletion modal state
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || '');
      setAvatarUrl(user.avatar_url || '');
      setPreferredLanguage(user.preferred_language || language || 'fr');
      setAvatarPreviewError(false);
    }
  }, [user, language]);

  // Allow closing the GDPR modal with Escape
  useEffect(() => {
    if (!isDeleteModalOpen) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !deleting) {
        setIsDeleteModalOpen(false);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDeleteModalOpen, deleting]);

  function validateProfile() {
    const errors = {};
    if (!fullName.trim()) {
      errors.full_name = t('profile.validation_full_name');
    }

    const trimmedAvatar = avatarUrl.trim();
    if (trimmedAvatar && !isValidHttpUrl(trimmedAvatar)) {
      errors.avatar_url = t('profile.validation_avatar_url');
    }

    return errors;
  }

  async function handleSaveProfile(e) {
    e.preventDefault();
    const errors = validateProfile();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      const trimmedAvatar = avatarUrl.trim();
      const payload = {
        full_name: fullName.trim(),
        preferred_language: preferredLanguage,
      };

      if (trimmedAvatar) {
        payload.avatar_url = trimmedAvatar;
      } else if (user?.avatar_url) {
        payload.avatar_url = null;
      }

      const { data } = await apiClient.patch('/users/me', payload);

      // Updating AuthContext also triggers LanguageContext to sync i18n if preferred_language changed
      updateUserState(data);
      showSuccess(t('profile.update_success'));
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  }

  function handleOpenDeleteModal() {
    setConfirmEmail('');
    setDeleteError('');
    setIsDeleteModalOpen(true);
  }

  async function handleConfirmDelete(e) {
    e.preventDefault();

    if (
      confirmEmail.trim().toLowerCase() !==
      (user?.email || '').trim().toLowerCase()
    ) {
      setDeleteError(t('profile.delete_confirm_mismatch'));
      return;
    }

    setDeleteError('');
    setDeleting(true);
    try {
      await apiClient.delete('/users/me');
      setIsDeleteModalOpen(false);
      logout();
      showSuccess(t('profile.delete_success'));
      navigate('/login', { replace: true });
    } catch (err) {
      const message = getApiErrorMessage(err, t);
      setDeleteError(message);
      showError(message);
    } finally {
      setDeleting(false);
    }
  }

  const trimmedPreviewUrl = avatarUrl.trim();
  const showAvatarImage =
    Boolean(trimmedPreviewUrl) &&
    isValidHttpUrl(trimmedPreviewUrl) &&
    !avatarPreviewError;

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-brand-text">
          {t('profile.title')}
        </h1>
        <p className="text-sm text-brand-muted mt-1">{t('profile.subtitle')}</p>
      </div>

      {/* User Identity Summary Banner */}
      <section className="bg-brand-surface border border-brand-border rounded-xl shadow-sm p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center gap-4">
        {showAvatarImage ? (
          <img
            src={trimmedPreviewUrl}
            alt={fullName || user?.full_name || ''}
            onError={() => setAvatarPreviewError(true)}
            className="w-16 h-16 rounded-full object-cover border-2 border-brand-primary/20 shrink-0"
          />
        ) : (
          <div className="w-16 h-16 rounded-full bg-brand-primary text-white text-xl font-bold flex items-center justify-center shrink-0">
            {getInitials(fullName || user?.full_name)}
          </div>
        )}

        <div className="min-w-0">
          <h2 className="text-lg font-bold text-brand-text truncate">
            {user?.full_name}
          </h2>
          <p className="text-sm text-brand-muted truncate">{user?.email}</p>
          {user?.created_at && (
            <p className="text-xs text-brand-muted mt-1 inline-flex items-center gap-1.5">
              <span className="material-icons text-sm" aria-hidden="true">
                calendar_today
              </span>
              <span>
                {t('profile.member_since', {
                  date: formatDate(user.created_at, language) || '',
                })}
              </span>
            </p>
          )}
        </div>
      </section>

      {/* Account Information Form */}
      <section className="bg-brand-surface border border-brand-border rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-brand-border flex items-center gap-2">
          <span
            className="material-icons text-xl text-brand-primary"
            aria-hidden="true"
          >
            manage_accounts
          </span>
          <h2 className="text-base font-bold text-brand-text">
            {t('profile.section_details')}
          </h2>
        </div>

        <form onSubmit={handleSaveProfile} className="p-5 sm:p-6 space-y-4" noValidate>
          {/* Full Name */}
          <div>
            <label
              htmlFor="profile-full-name"
              className="block text-sm font-medium text-brand-text mb-1"
            >
              {t('profile.field_full_name')} *
            </label>
            <input
              id="profile-full-name"
              type="text"
              maxLength={120}
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (fieldErrors.full_name) {
                  setFieldErrors((prev) => ({ ...prev, full_name: undefined }));
                }
              }}
              aria-invalid={Boolean(fieldErrors.full_name)}
              className={`w-full px-3.5 py-2.5 rounded-lg border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent ${
                fieldErrors.full_name ? 'border-status-danger' : 'border-brand-border'
              }`}
            />
            {fieldErrors.full_name && (
              <p className="mt-1 text-xs text-status-danger" role="alert">
                {fieldErrors.full_name}
              </p>
            )}
          </div>

          {/* Read-only Email */}
          <div>
            <label
              htmlFor="profile-email"
              className="block text-sm font-medium text-brand-text mb-1"
            >
              {t('profile.field_email')}
            </label>
            <input
              id="profile-email"
              type="email"
              value={user?.email || ''}
              disabled
              readOnly
              className="w-full px-3.5 py-2.5 rounded-lg border border-brand-border text-sm bg-slate-100 text-brand-muted cursor-not-allowed"
            />
            <p className="mt-1 text-xs text-brand-muted">
              {t('profile.email_readonly_hint')}
            </p>
          </div>

          {/* Avatar URL */}
          <div>
            <label
              htmlFor="profile-avatar-url"
              className="block text-sm font-medium text-brand-text mb-1"
            >
              {t('profile.field_avatar_url')}
            </label>
            <input
              id="profile-avatar-url"
              type="url"
              maxLength={500}
              value={avatarUrl}
              onChange={(e) => {
                setAvatarUrl(e.target.value);
                setAvatarPreviewError(false);
                if (fieldErrors.avatar_url) {
                  setFieldErrors((prev) => ({ ...prev, avatar_url: undefined }));
                }
              }}
              placeholder={t('profile.field_avatar_placeholder')}
              aria-invalid={Boolean(fieldErrors.avatar_url)}
              className={`w-full px-3.5 py-2.5 rounded-lg border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent ${
                fieldErrors.avatar_url ? 'border-status-danger' : 'border-brand-border'
              }`}
            />
            {fieldErrors.avatar_url && (
              <p className="mt-1 text-xs text-status-danger" role="alert">
                {fieldErrors.avatar_url}
              </p>
            )}
          </div>

          {/* Preferred Language */}
          <div>
            <label
              htmlFor="profile-language"
              className="block text-sm font-medium text-brand-text mb-1"
            >
              {t('profile.field_language')}
            </label>
            <select
              id="profile-language"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value)}
              className="w-full sm:w-64 px-3.5 py-2.5 rounded-lg border border-brand-border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
            >
              <option value="fr">Français</option>
              <option value="en">English</option>
            </select>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <span className="material-icons text-base" aria-hidden="true">
                save
              </span>
              <span>{saving ? t('profile.saving') : t('profile.save_button')}</span>
            </button>
          </div>
        </form>
      </section>

      {/* GDPR Right to Erasure Danger Zone */}
      <section className="bg-brand-surface border border-red-200 rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-red-200 bg-red-50/60 flex items-center gap-2">
          <span
            className="material-icons text-xl text-status-danger"
            aria-hidden="true"
          >
            gpp_maybe
          </span>
          <h2 className="text-base font-bold text-status-danger">
            {t('profile.gdpr_title')}
          </h2>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-sm text-brand-text leading-relaxed">
            {t('profile.gdpr_description')}
          </p>
          <p className="text-xs text-brand-muted leading-relaxed">
            {t('profile.gdpr_constraint_note')}
          </p>

          <div className="pt-1">
            <button
              type="button"
              onClick={handleOpenDeleteModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-red-300 bg-white hover:bg-red-50 text-status-danger text-sm font-semibold transition-colors"
            >
              <span className="material-icons text-lg" aria-hidden="true">
                delete_forever
              </span>
              <span>{t('profile.delete_account_button')}</span>
            </button>
          </div>
        </div>
      </section>

      {/* GDPR Account Deletion Confirmation Modal */}
      {isDeleteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55"
          onClick={() => !deleting && setIsDeleteModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-account-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-brand-surface border border-brand-border rounded-xl shadow-xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-red-200 bg-red-50/70 flex items-center justify-between">
              <h2
                id="delete-account-dialog-title"
                className="text-base font-bold text-status-danger flex items-center gap-2"
              >
                <span className="material-icons text-xl" aria-hidden="true">
                  warning
                </span>
                <span>{t('profile.delete_modal_title')}</span>
              </h2>
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                disabled={deleting}
                aria-label={t('common.close')}
                className="p-1 rounded-lg text-brand-muted hover:text-brand-text hover:bg-white/70 transition-colors"
              >
                <span className="material-icons text-xl" aria-hidden="true">
                  close
                </span>
              </button>
            </div>

            <form onSubmit={handleConfirmDelete} className="p-6 space-y-4" noValidate>
              <p className="text-sm text-brand-muted leading-relaxed">
                {t('profile.delete_modal_message', { email: user?.email || '' })}
              </p>

              <div>
                <label
                  htmlFor="delete-confirm-email"
                  className="block text-xs font-semibold text-brand-text mb-1.5"
                >
                  {t('profile.delete_confirm_label')}
                </label>
                <input
                  id="delete-confirm-email"
                  type="email"
                  autoFocus
                  value={confirmEmail}
                  onChange={(e) => {
                    setConfirmEmail(e.target.value);
                    if (deleteError) setDeleteError('');
                  }}
                  placeholder={user?.email || ''}
                  aria-invalid={Boolean(deleteError)}
                  className={`w-full px-3.5 py-2 rounded-lg border text-sm bg-white text-brand-text focus:ring-2 focus:ring-status-danger focus:border-status-danger ${
                    deleteError ? 'border-status-danger' : 'border-brand-border'
                  }`}
                />
                {deleteError && (
                  <p className="mt-1.5 text-xs text-status-danger" role="alert">
                    {deleteError}
                  </p>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(false)}
                  disabled={deleting}
                  className="px-4 py-2 rounded-lg border border-brand-border text-sm font-medium text-brand-text hover:bg-brand-bg transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={deleting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-status-danger hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  <span className="material-icons text-base" aria-hidden="true">
                    delete_forever
                  </span>
                  <span>
                    {deleting
                      ? t('profile.deleting')
                      : t('profile.delete_account_button')}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
