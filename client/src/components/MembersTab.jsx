import { useCallback, useEffect, useState } from 'react';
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
import { InviteQrCodeModal, resolveInviteUrl } from './InviteQrCode';

function getInitials(fullName) {
  if (!fullName) return '?';
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export default function MembersTab({
  projectId,
  members,
  isLeader,
  invitationsRefreshKey,
  onOpenInviteModal,
  onMembersChanged,
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { language } = useLanguage();
  const { showSuccess, showError } = useToast();

  const [invitations, setInvitations] = useState([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState(null);
  const [memberToRemove, setMemberToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);
  const [qrInvite, setQrInvite] = useState(null);

  const loadInvitations = useCallback(async () => {
    if (!isLeader) {
      setInvitations([]);
      return;
    }
    setLoadingInvites(true);
    try {
      const { data } = await apiClient.get(`/projects/${projectId}/invitations`);
      setInvitations(Array.isArray(data) ? data : []);
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setLoadingInvites(false);
    }
  }, [isLeader, projectId, showError, t]);

  useEffect(() => {
    loadInvitations();
  }, [loadInvitations, invitationsRefreshKey]);

  async function handleRoleChange(targetUserId, newRole) {
    setUpdatingUserId(targetUserId);
    try {
      await apiClient.patch(
        `/projects/${projectId}/members/${targetUserId}`,
        { role: newRole }
      );
      showSuccess(t('workspace.members.role_updated'));
      await onMembersChanged?.();
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setUpdatingUserId(null);
    }
  }

  async function handleConfirmRemove() {
    if (!memberToRemove) return;
    setRemoving(true);
    try {
      await apiClient.delete(
        `/projects/${projectId}/members/${memberToRemove.user_id}`
      );
      showSuccess(t('workspace.members.remove_success'));
      setMemberToRemove(null);
      await onMembersChanged?.();
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setRemoving(false);
    }
  }

  async function handleCopyInviteUrl(url) {
    try {
      await navigator.clipboard.writeText(url);
      showSuccess(t('workspace.members.link_copied'));
    } catch {
      showError(t('workspace.members.copy_failed'));
    }
  }

  return (
    <div className="space-y-6">
      {/* Members Card */}
      <section className="bg-brand-surface border border-brand-border rounded-xl shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-brand-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="material-icons text-xl text-brand-primary" aria-hidden="true">
              group
            </span>
            <h2 className="text-base font-bold text-brand-text">
              {t('workspace.members.title')} ({members.length})
            </h2>
          </div>

          {isLeader && (
            <button
              type="button"
              onClick={onOpenInviteModal}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-semibold transition-colors self-start sm:self-auto"
            >
              <span className="material-icons text-base" aria-hidden="true">
                person_add
              </span>
              <span>{t('workspace.members.invite_button')}</span>
            </button>
          )}
        </div>

        <ul className="divide-y divide-brand-border">
          {members.map((member) => {
            const isCurrentUser = Number(member.user_id) === Number(user?.id);
            const isUpdating = updatingUserId === member.user_id;

            return (
              <li
                key={member.user_id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {member.avatar_url ? (
                    <img
                      src={member.avatar_url}
                      alt={member.full_name}
                      className="w-10 h-10 rounded-full object-cover border border-brand-border shrink-0"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-brand-accent text-white text-sm font-semibold flex items-center justify-center shrink-0">
                      {getInitials(member.full_name)}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-semibold text-brand-text truncate">
                        {member.full_name}
                      </p>
                      {isCurrentUser && (
                        <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-blue-50 text-brand-primary border border-blue-200">
                          {t('workspace.members.you_badge')}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-brand-muted truncate">
                      {member.email}
                    </p>
                    <p className="text-[11px] text-brand-muted mt-0.5">
                      {t('workspace.members.joined_on', {
                        date: formatDate(member.joined_at, language) || '',
                      })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 self-end sm:self-center shrink-0">
                  {isLeader ? (
                    <>
                      <label htmlFor={`role-select-${member.user_id}`} className="sr-only">
                        {t('workspace.members.role_label')}
                      </label>
                      <select
                        id={`role-select-${member.user_id}`}
                        value={member.role}
                        disabled={isUpdating}
                        onChange={(e) =>
                          handleRoleChange(member.user_id, e.target.value)
                        }
                        className="px-3 py-1.5 rounded-lg border border-brand-border text-xs font-semibold bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent disabled:opacity-60"
                      >
                        <option value="LEADER">{t('roles.LEADER')}</option>
                        <option value="MEMBER">{t('roles.MEMBER')}</option>
                      </select>

                      {!isCurrentUser && (
                        <button
                          type="button"
                          onClick={() => setMemberToRemove(member)}
                          disabled={isUpdating}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-status-danger hover:bg-red-50 disabled:opacity-60 text-xs font-semibold transition-colors"
                        >
                          <span className="material-icons text-sm" aria-hidden="true">
                            person_remove
                          </span>
                          <span>{t('workspace.members.remove_button')}</span>
                        </button>
                      )}
                    </>
                  ) : (
                    <span
                      className={`px-2.5 py-1 text-xs font-semibold rounded-full border ${getRoleBadgeClasses(
                        member.role
                      )}`}
                    >
                      {t(`roles.${member.role}`)}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Invitations Card (LEADER only) */}
      {isLeader && (
        <section className="bg-brand-surface border border-brand-border rounded-xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-brand-border flex items-center gap-2">
            <span className="material-icons text-xl text-brand-primary" aria-hidden="true">
              mail_outline
            </span>
            <h2 className="text-base font-bold text-brand-text">
              {t('workspace.members.invitations_title')} ({invitations.length})
            </h2>
          </div>

          {loadingInvites ? (
            <div className="p-6 space-y-3 animate-pulse">
              <div className="h-10 bg-slate-100 rounded-lg" />
              <div className="h-10 bg-slate-100 rounded-lg" />
            </div>
          ) : invitations.length === 0 ? (
            <p className="p-6 text-sm text-brand-muted text-center">
              {t('workspace.members.no_invitations')}
            </p>
          ) : (
            <ul className="divide-y divide-brand-border">
              {invitations.map((inv) => (
                <li
                  key={inv.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="material-icons text-base text-brand-primary"
                        aria-hidden="true"
                      >
                        {inv.email ? 'alternate_email' : 'link'}
                      </span>
                      <p className="text-sm font-semibold text-brand-text truncate">
                        {inv.email || t('workspace.members.open_link_label')}
                      </p>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${getRoleBadgeClasses(
                          inv.role
                        )}`}
                      >
                        {t(`roles.${inv.role}`)}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${getStatusBadgeClasses(
                          inv.status
                        )}`}
                      >
                        {t(`status.${inv.status}`)}
                      </span>
                    </div>

                    <p className="text-xs text-brand-muted mt-1">
                      {t('workspace.members.invited_by', { name: inv.inviter_name })} •{' '}
                      {t('workspace.members.expires_label', {
                        date: formatDate(inv.expires_at, language, true) || '',
                      })}
                    </p>
                  </div>

                  {inv.status === 'PENDING' && (
                    <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                      <button
                        type="button"
                        onClick={() => setQrInvite(inv)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border text-xs font-semibold text-brand-text hover:bg-brand-bg transition-colors"
                      >
                        <span className="material-icons text-sm text-brand-primary" aria-hidden="true">
                          qr_code_2
                        </span>
                        <span>{t('workspace.members.qr_code')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyInviteUrl(resolveInviteUrl(inv))}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border text-xs font-semibold text-brand-text hover:bg-brand-bg transition-colors"
                      >
                        <span className="material-icons text-sm text-brand-primary" aria-hidden="true">
                          content_copy
                        </span>
                        <span>{t('workspace.members.copy_link')}</span>
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* Invitation QR Code Modal */}
      <InviteQrCodeModal
        invite={qrInvite}
        onClose={() => setQrInvite(null)}
        onCopyUrl={handleCopyInviteUrl}
      />

      {/* Remove Member Confirmation Modal */}
      {memberToRemove && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          onClick={() => !removing && setMemberToRemove(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-member-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-brand-surface border border-brand-border rounded-xl shadow-xl p-6 space-y-4"
          >
            <h3
              id="remove-member-dialog-title"
              className="text-lg font-bold text-brand-text"
            >
              {t('workspace.members.remove_confirm_title')}
            </h3>
            <p className="text-sm text-brand-muted">
              {t('workspace.members.remove_confirm_message', {
                name: memberToRemove.full_name,
              })}
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setMemberToRemove(null)}
                disabled={removing}
                className="px-4 py-2 rounded-lg border border-brand-border text-sm font-medium text-brand-text hover:bg-brand-bg transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmRemove}
                disabled={removing}
                className="px-4 py-2 rounded-lg bg-status-danger hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {removing
                  ? t('auth.submitting')
                  : t('workspace.members.remove_button')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}