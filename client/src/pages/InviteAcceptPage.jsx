import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import {
  formatDate,
  getRoleBadgeClasses,
  getStatusBadgeClasses,
} from '../utils/formatters';

export default function InviteAcceptPage() {
  const { token } = useParams();
  const { t } = useTranslation();
  const { user } = useAuth();
  const { language } = useLanguage();
  const { showSuccess, showInfo, showError } = useToast();
  const navigate = useNavigate();

  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [alreadyMember, setAlreadyMember] = useState(false);
  const [actionState, setActionState] = useState(null); // 'accepting' | 'declining' | null

  const loadInvitation = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    setAlreadyMember(false);
    try {
      const { data } = await apiClient.get(`/invitations/${encodeURIComponent(token)}`);
      setInvite(data);
    } catch (err) {
      setLoadError(getApiErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [token, t]);

  useEffect(() => {
    loadInvitation();
  }, [loadInvitation]);

  async function handleAccept() {
    if (!invite) return;
    setActionState('accepting');
    try {
      const { data } = await apiClient.post(
        `/invitations/${encodeURIComponent(token)}/accept`
      );
      showSuccess(t('invite.accept_success'));
      navigate(`/projects/${data.project_id}`, { replace: true });
    } catch (err) {
      const code = err.response?.data?.code;
      if (code === 'ALREADY_PROJECT_MEMBER') {
        setAlreadyMember(true);
      }
      if (code === 'INVITATION_EXPIRED') {
        setInvite((prev) => (prev ? { ...prev, status: 'EXPIRED' } : prev));
      }
      showError(getApiErrorMessage(err, t));
    } finally {
      setActionState(null);
    }
  }

  async function handleDecline() {
    if (!invite) return;
    setActionState('declining');
    try {
      await apiClient.post(`/invitations/${encodeURIComponent(token)}/decline`);
      setInvite((prev) => (prev ? { ...prev, status: 'DECLINED' } : prev));
      showInfo(t('invite.decline_success'));
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setActionState(null);
    }
  }

  if (loading) {
    return (
      <div
        className="max-w-xl mx-auto mt-6 bg-brand-surface border border-brand-border rounded-xl p-8 shadow-sm animate-pulse space-y-4"
        role="status"
        aria-live="polite"
      >
        <div className="h-6 w-48 bg-slate-200 rounded" />
        <div className="h-4 w-full bg-slate-200 rounded" />
        <div className="h-24 w-full bg-slate-100 rounded-lg" />
      </div>
    );
  }

  if (loadError || !invite) {
    return (
      <div className="max-w-xl mx-auto mt-6 bg-brand-surface border border-red-200 rounded-xl p-8 shadow-sm text-center">
        <span
          className="material-icons text-5xl text-status-danger mb-3"
          aria-hidden="true"
        >
          error_outline
        </span>
        <h1 className="text-lg font-bold text-brand-text">
          {t('invite.page_title')}
        </h1>
        <p className="mt-2 text-sm text-brand-muted">{loadError}</p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={loadInvitation}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-brand-border text-sm font-medium text-brand-text hover:bg-brand-bg transition-colors"
          >
            <span className="material-icons text-base" aria-hidden="true">
              refresh
            </span>
            <span>{t('common.retry')}</span>
          </button>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold transition-colors"
          >
            <span className="material-icons text-base" aria-hidden="true">
              arrow_back
            </span>
            <span>{t('invite.back_to_dashboard')}</span>
          </Link>
        </div>
      </div>
    );
  }

  const isPending = invite.status === 'PENDING';
  const isBusy = actionState !== null;

  return (
    <div className="max-w-xl mx-auto mt-4 sm:mt-8">
      <div className="bg-brand-surface border border-brand-border rounded-xl shadow-sm overflow-hidden">
        {/* Card header */}
        <div className="bg-brand-primary text-white px-6 py-5 flex items-center gap-3">
          <div className="w-11 h-11 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            <span className="material-icons text-2xl" aria-hidden="true">
              {invite.is_shareable_link ? 'link' : 'mail'}
            </span>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-blue-100 uppercase tracking-wide">
              {t('invite.page_title')}
            </p>
            <h1 className="text-xl font-bold truncate">
              {invite.project_title}
            </h1>
          </div>
        </div>

        {/* Card body */}
        <div className="p-6 space-y-5">
          {invite.project_description && (
            <p className="text-sm text-brand-muted leading-relaxed">
              {invite.project_description}
            </p>
          )}

          {/* Invitation metadata */}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-brand-bg rounded-xl p-4 border border-brand-border/80 text-sm">
            <div>
              <dt className="text-xs text-brand-muted">{t('invite.type_label')}</dt>
              <dd className="mt-1 font-medium text-brand-text flex items-center gap-1.5">
                <span className="material-icons text-base text-brand-primary" aria-hidden="true">
                  {invite.is_shareable_link ? 'link' : 'alternate_email'}
                </span>
                <span>
                  {invite.is_shareable_link
                    ? t('invite.type_link')
                    : t('invite.type_email')}
                </span>
              </dd>
            </div>

            <div>
              <dt className="text-xs text-brand-muted">{t('invite.assigned_role')}</dt>
              <dd className="mt-1">
                <span
                  className={`inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full border ${getRoleBadgeClasses(
                    invite.role
                  )}`}
                >
                  {t(`roles.${invite.role}`)}
                </span>
              </dd>
            </div>

            <div>
              <dt className="text-xs text-brand-muted">{t('invite.status_label')}</dt>
              <dd className="mt-1">
                <span
                  className={`inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full border ${getStatusBadgeClasses(
                    invite.status
                  )}`}
                >
                  {t(`status.${invite.status}`)}
                </span>
              </dd>
            </div>

            <div>
              <dt className="text-xs text-brand-muted">{t('invite.expires_at')}</dt>
              <dd className="mt-1 font-medium text-brand-text">
                {formatDate(invite.expires_at, language, true)}
              </dd>
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-brand-border/70 flex flex-wrap items-center justify-between gap-2 text-xs text-brand-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="material-icons text-sm" aria-hidden="true">
                  person
                </span>
                <span>{t('invite.invited_by', { name: invite.inviter_name })}</span>
              </span>
              {user?.email && (
                <span>{t('invite.signed_in_as', { email: user.email })}</span>
              )}
            </div>
          </dl>

          {/* Actions or inactive state notice */}
          {alreadyMember ? (
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-end gap-3">
              <Link
                to={`/projects/${invite.project_id}`}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold transition-colors"
              >
                <span className="material-icons text-lg" aria-hidden="true">
                  workspaces
                </span>
                <span>{t('invite.already_member_cta')}</span>
              </Link>
            </div>
          ) : isPending ? (
            <div className="pt-2 flex flex-col-reverse sm:flex-row items-center justify-end gap-3">
              {!invite.is_shareable_link && (
                <button
                  type="button"
                  onClick={handleDecline}
                  disabled={isBusy}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg border border-red-200 text-status-danger hover:bg-red-50 disabled:opacity-60 text-sm font-semibold transition-colors"
                >
                  <span className="material-icons text-lg" aria-hidden="true">
                    cancel
                  </span>
                  <span>
                    {actionState === 'declining'
                      ? t('invite.declining')
                      : t('invite.decline_button')}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleAccept}
                disabled={isBusy}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                <span className="material-icons text-lg" aria-hidden="true">
                  check_circle
                </span>
                <span>
                  {actionState === 'accepting'
                    ? t('invite.accepting')
                    : t('invite.accept_button')}
                </span>
              </button>
            </div>
          ) : (
            <div className="rounded-lg bg-slate-50 border border-brand-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-brand-muted">
                {t('invite.inactive_notice', {
                  status: t(`status.${invite.status}`),
                })}
              </p>
              <Link
                to="/dashboard"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-semibold shrink-0 transition-colors"
              >
                <span className="material-icons text-base" aria-hidden="true">
                  arrow_back
                </span>
                <span>{t('invite.back_to_dashboard')}</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
