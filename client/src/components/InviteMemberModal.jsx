import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';

export default function InviteMemberModal({ isOpen, projectId, onClose, onCreated }) {
  const { t } = useTranslation();
  const { showSuccess, showError } = useToast();

  const [mode, setMode] = useState('email'); // 'email' | 'link'
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('MEMBER');
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [createdInvite, setCreatedInvite] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setMode('email');
      setEmail('');
      setRole('MEMBER');
      setExpiresInDays(7);
      setFieldErrors({});
      setCreatedInvite(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  function validate() {
    const errors = {};
    if (mode === 'email') {
      if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        errors.email = t('workspace.invite_modal.validation_email');
      }
    }

    const days = Number(expiresInDays);
    if (!Number.isInteger(days) || days < 1 || days > 30) {
      errors.expires_in_days = t('workspace.invite_modal.validation_days');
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
      const payload = {
        email: mode === 'email' ? email.trim() : null,
        role,
        expires_in_days: Number(expiresInDays),
      };

      const { data } = await apiClient.post(
        `/projects/${projectId}/invitations`,
        payload
      );

      setCreatedInvite(data);
      showSuccess(t('workspace.invite_modal.created_success'));
      onCreated?.(data);
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyUrl(url) {
    try {
      await navigator.clipboard.writeText(url);
      showSuccess(t('workspace.members.link_copied'));
    } catch {
      showError(t('workspace.members.copy_failed'));
    }
  }

  const resolvedInviteUrl = createdInvite
    ? createdInvite.token
      ? `${window.location.origin}/invite/${createdInvite.token}`
      : createdInvite.invite_url
    : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      onClick={() => !submitting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-member-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-brand-surface border border-brand-border rounded-xl shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-brand-border flex items-center justify-between">
          <h2
            id="invite-member-modal-title"
            className="text-lg font-bold text-brand-text"
          >
            {t('workspace.invite_modal.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-brand-muted hover:text-brand-text hover:bg-brand-bg transition-colors"
          >
            <span className="material-icons text-xl" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="p-6">
          {createdInvite ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-status-success font-semibold text-sm">
                <span className="material-icons text-xl" aria-hidden="true">
                  check_circle
                </span>
                <span>{t('workspace.invite_modal.share_link_ready')}</span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={resolvedInviteUrl}
                  onFocus={(e) => e.target.select()}
                  aria-label={t('workspace.invite_modal.share_link_ready')}
                  className="flex-1 px-3 py-2 rounded-lg border border-brand-border bg-brand-bg text-xs font-mono text-brand-text"
                />
                <button
                  type="button"
                  onClick={() => handleCopyUrl(resolvedInviteUrl)}
                  className="px-3.5 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <span className="material-icons text-base" aria-hidden="true">
                    content_copy
                  </span>
                  <span>{t('workspace.members.copy_link')}</span>
                </button>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setCreatedInvite(null);
                    setEmail('');
                    setFieldErrors({});
                  }}
                  className="px-4 py-2 rounded-lg border border-brand-border text-sm font-medium text-brand-text hover:bg-brand-bg transition-colors"
                >
                  {t('workspace.invite_modal.create_another')}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold transition-colors"
                >
                  {t('common.close')}
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {/* Mode switcher: Email vs Shareable Link */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-brand-bg rounded-lg border border-brand-border">
                <button
                  type="button"
                  onClick={() => {
                    setMode('email');
                    setFieldErrors({});
                  }}
                  className={`py-2 px-3 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'email'
                      ? 'bg-brand-surface text-brand-primary shadow-sm'
                      : 'text-brand-muted hover:text-brand-text'
                  }`}
                >
                  <span className="material-icons text-base" aria-hidden="true">
                    mail
                  </span>
                  <span>{t('workspace.invite_modal.mode_email')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode('link');
                    setFieldErrors({});
                  }}
                  className={`py-2 px-3 rounded-md text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    mode === 'link'
                      ? 'bg-brand-surface text-brand-primary shadow-sm'
                      : 'text-brand-muted hover:text-brand-text'
                  }`}
                >
                  <span className="material-icons text-base" aria-hidden="true">
                    link
                  </span>
                  <span>{t('workspace.invite_modal.mode_link')}</span>
                </button>
              </div>

              {mode === 'email' ? (
                <div>
                  <label
                    htmlFor="invite-email-input"
                    className="block text-sm font-medium text-brand-text mb-1"
                  >
                    {t('workspace.invite_modal.email_label')} *
                  </label>
                  <input
                    id="invite-email-input"
                    type="email"
                    autoFocus
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) {
                        setFieldErrors((prev) => ({ ...prev, email: undefined }));
                      }
                    }}
                    placeholder={t('workspace.invite_modal.email_placeholder')}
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
              ) : (
                <div className="rounded-lg bg-blue-50/70 border border-blue-200/80 p-3.5 text-xs text-brand-primary flex items-start gap-2">
                  <span className="material-icons text-base shrink-0 mt-0.5" aria-hidden="true">
                    info
                  </span>
                  <span>{t('workspace.invite_modal.link_hint')}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="invite-role-select"
                    className="block text-sm font-medium text-brand-text mb-1"
                  >
                    {t('workspace.invite_modal.role_label')}
                  </label>
                  <select
                    id="invite-role-select"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-brand-border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
                  >
                    <option value="MEMBER">{t('roles.MEMBER')}</option>
                    <option value="LEADER">{t('roles.LEADER')}</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="invite-days-input"
                    className="block text-sm font-medium text-brand-text mb-1"
                  >
                    {t('workspace.invite_modal.expires_label')}
                  </label>
                  <input
                    id="invite-days-input"
                    type="number"
                    min={1}
                    max={30}
                    value={expiresInDays}
                    onChange={(e) => {
                      setExpiresInDays(e.target.value);
                      if (fieldErrors.expires_in_days) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          expires_in_days: undefined,
                        }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.expires_in_days)}
                    className={`w-full px-3.5 py-2.5 rounded-lg border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent ${
                      fieldErrors.expires_in_days
                        ? 'border-status-danger'
                        : 'border-brand-border'
                    }`}
                  />
                  {fieldErrors.expires_in_days && (
                    <p className="mt-1 text-xs text-status-danger" role="alert">
                      {fieldErrors.expires_in_days}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg border border-brand-border text-sm font-medium text-brand-text hover:bg-brand-bg transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <span className="material-icons text-base" aria-hidden="true">
                    {mode === 'email' ? 'send' : 'add_link'}
                  </span>
                  <span>
                    {submitting
                      ? t('auth.submitting')
                      : mode === 'email'
                      ? t('workspace.invite_modal.submit_email')
                      : t('workspace.invite_modal.submit_link')}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}