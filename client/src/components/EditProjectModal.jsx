import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { datetimeLocalToIso, isoToDatetimeLocal } from '../utils/formatters';
import AiTextAssistButton from './AiTextAssistButton';

const PROJECT_STATUSES = ['ACTIVE', 'COMPLETED', 'ARCHIVED'];

export default function EditProjectModal({ isOpen, project, onClose, onUpdated }) {
  const { t } = useTranslation();
  const { showSuccess, showError } = useToast();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [deadline, setDeadline] = useState('');
  const [titleError, setTitleError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen && project) {
      setTitle(project.title || '');
      setDescription(project.description || '');
      setStatus(project.status || 'ACTIVE');
      setDeadline(isoToDatetimeLocal(project.deadline));
      setTitleError('');
    }
  }, [isOpen, project]);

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

  if (!isOpen || !project) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError(t('projects.validation.title_required'));
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() ? description.trim() : null,
        status,
        deadline: datetimeLocalToIso(deadline),
      };

      const { data } = await apiClient.patch(`/projects/${project.id}`, payload);
      showSuccess(t('workspace.update_success'));
      onUpdated?.(data);
      onClose();
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      onClick={() => !submitting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-project-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-brand-surface border border-brand-border rounded-xl shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-brand-border flex items-center justify-between">
          <h2
            id="edit-project-modal-title"
            className="text-lg font-bold text-brand-text"
          >
            {t('workspace.edit_modal_title')}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4" noValidate>
          <div>
            <label
              htmlFor="edit-project-title"
              className="block text-sm font-medium text-brand-text mb-1"
            >
              {t('projects.field_title')} *
            </label>
            <input
              id="edit-project-title"
              type="text"
              maxLength={150}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (titleError) setTitleError('');
              }}
              aria-invalid={Boolean(titleError)}
              className={`w-full px-3.5 py-2.5 rounded-lg border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent ${
                titleError ? 'border-status-danger' : 'border-brand-border'
              }`}
            />
            {titleError && (
              <p className="mt-1 text-xs text-status-danger" role="alert">
                {titleError}
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="edit-project-description"
                className="block text-sm font-medium text-brand-text"
              >
                {t('projects.field_description')}
              </label>
              <AiTextAssistButton
                targetType="project"
                title={title}
                value={description}
                onChange={setDescription}
                disabled={submitting}
              />
            </div>
            <textarea
              id="edit-project-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-brand-border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="edit-project-status"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('workspace.field_status')}
              </label>
              <select
                id="edit-project-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-brand-border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
              >
                {PROJECT_STATUSES.map((opt) => (
                  <option key={opt} value={opt}>
                    {t(`status.${opt}`)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="edit-project-deadline"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('projects.field_deadline')}
              </label>
              <input
                id="edit-project-deadline"
                type="datetime-local"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-brand-border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
              />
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
                save
              </span>
              <span>
                {submitting ? t('auth.submitting') : t('common.save')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
