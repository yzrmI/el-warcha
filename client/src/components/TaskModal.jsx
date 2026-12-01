import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import { datetimeLocalToIso, isoToDatetimeLocal } from '../utils/formatters';
import AiTextAssistButton from './AiTextAssistButton';

const PRIORITY_OPTIONS = ['LOW', 'MEDIUM', 'HIGH'];

export default function TaskModal({
  isOpen,
  projectId,
  projectDescription = '',
  members,
  miniProjects,
  task = null,
  defaultMiniProjectId = '',
  onClose,
  onSaved,
}) {
  const { t } = useTranslation();
  const { showSuccess, showError } = useToast();

  const isEditMode = Boolean(task);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [miniProjectId, setMiniProjectId] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [deadline, setDeadline] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    if (task) {
      setTitle(task.title || '');
      setDescription(task.description || '');
      setMiniProjectId(
        task.mini_project_id ? String(task.mini_project_id) : ''
      );
      setAssigneeId(task.assignee_id ? String(task.assignee_id) : '');
      setPriority(task.priority || 'MEDIUM');
      setDeadline(isoToDatetimeLocal(task.deadline));
    } else {
      setTitle('');
      setDescription('');
      setMiniProjectId(defaultMiniProjectId ? String(defaultMiniProjectId) : '');
      setAssigneeId('');
      setPriority('MEDIUM');
      setDeadline('');
    }
    setFieldErrors({});
  }, [isOpen, task, defaultMiniProjectId]);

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
    if (!title.trim()) {
      errors.title = t('workspace.tasks.validation_title_required');
    }
    if (!assigneeId) {
      errors.assignee_id = t('workspace.tasks.validation_assignee_required');
    }
    if (!deadline || !datetimeLocalToIso(deadline)) {
      errors.deadline = t('workspace.tasks.validation_deadline_required');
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
        mini_project_id: miniProjectId ? Number(miniProjectId) : null,
        title: title.trim(),
        description: description.trim() ? description.trim() : null,
        assignee_id: Number(assigneeId),
        priority,
        deadline: datetimeLocalToIso(deadline),
      };

      const response = isEditMode
        ? await apiClient.patch(`/tasks/${task.id}`, payload)
        : await apiClient.post(`/projects/${projectId}/tasks`, payload);

      showSuccess(
        isEditMode
          ? t('workspace.tasks.update_success')
          : t('workspace.tasks.create_success')
      );
      onSaved?.(response.data);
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
        aria-labelledby="task-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-brand-surface border border-brand-border rounded-xl shadow-xl"
      >
        <div className="px-6 py-4 border-b border-brand-border flex items-center justify-between sticky top-0 bg-brand-surface z-10">
          <h2 id="task-modal-title" className="text-lg font-bold text-brand-text">
            {isEditMode
              ? t('workspace.tasks.edit_modal_title')
              : t('workspace.tasks.create_modal_title')}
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
          {/* Title */}
          <div>
            <label
              htmlFor="task-title-input"
              className="block text-sm font-medium text-brand-text mb-1"
            >
              {t('workspace.tasks.field_title')} *
            </label>
            <input
              id="task-title-input"
              type="text"
              maxLength={180}
              autoFocus
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (fieldErrors.title) {
                  setFieldErrors((prev) => ({ ...prev, title: undefined }));
                }
              }}
              placeholder={t('workspace.tasks.field_title_placeholder')}
              aria-invalid={Boolean(fieldErrors.title)}
              className={`w-full px-3.5 py-2.5 rounded-lg border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent ${
                fieldErrors.title ? 'border-status-danger' : 'border-brand-border'
              }`}
            />
            {fieldErrors.title && (
              <p className="mt-1 text-xs text-status-danger" role="alert">
                {fieldErrors.title}
              </p>
            )}
          </div>

          {/* Description */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="task-description-input"
                className="block text-sm font-medium text-brand-text"
              >
                {t('workspace.tasks.field_description')}
              </label>
              <AiTextAssistButton
                targetType="task"
                title={title}
                value={description}
                context={projectDescription}
                onChange={setDescription}
                disabled={submitting}
              />
            </div>
            <textarea
              id="task-description-input"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('workspace.tasks.field_description_placeholder')}
              className="w-full px-3.5 py-2.5 rounded-lg border border-brand-border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent resize-y"
            />
          </div>

          {/* Assignee & Mini-project */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="task-assignee-select"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('workspace.tasks.field_assignee')} *
              </label>
              <select
                id="task-assignee-select"
                value={assigneeId}
                onChange={(e) => {
                  setAssigneeId(e.target.value);
                  if (fieldErrors.assignee_id) {
                    setFieldErrors((prev) => ({ ...prev, assignee_id: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.assignee_id)}
                className={`w-full px-3.5 py-2.5 rounded-lg border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent ${
                  fieldErrors.assignee_id
                    ? 'border-status-danger'
                    : 'border-brand-border'
                }`}
              >
                <option value="">{t('workspace.tasks.select_assignee')}</option>
                {members.map((member) => (
                  <option key={member.user_id} value={String(member.user_id)}>
                    {member.full_name} ({t(`roles.${member.role}`)})
                  </option>
                ))}
              </select>
              {fieldErrors.assignee_id && (
                <p className="mt-1 text-xs text-status-danger" role="alert">
                  {fieldErrors.assignee_id}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="task-miniproject-select"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('workspace.tasks.field_mini_project')}
              </label>
              <select
                id="task-miniproject-select"
                value={miniProjectId}
                onChange={(e) => setMiniProjectId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-brand-border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
              >
                <option value="">{t('workspace.tasks.no_mini_project')}</option>
                {miniProjects.map((mp) => (
                  <option key={mp.id} value={String(mp.id)}>
                    {mp.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Priority & Mandatory Deadline */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="task-priority-select"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('workspace.tasks.field_priority')}
              </label>
              <select
                id="task-priority-select"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-brand-border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
              >
                {PRIORITY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {t(`priority.${opt}`)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="task-deadline-input"
                className="block text-sm font-medium text-brand-text mb-1"
              >
                {t('workspace.tasks.field_deadline')} *
              </label>
              <input
                id="task-deadline-input"
                type="datetime-local"
                value={deadline}
                onChange={(e) => {
                  setDeadline(e.target.value);
                  if (fieldErrors.deadline) {
                    setFieldErrors((prev) => ({ ...prev, deadline: undefined }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.deadline)}
                className={`w-full px-3.5 py-2.5 rounded-lg border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent ${
                  fieldErrors.deadline
                    ? 'border-status-danger'
                    : 'border-brand-border'
                }`}
              />
              {fieldErrors.deadline && (
                <p className="mt-1 text-xs text-status-danger" role="alert">
                  {fieldErrors.deadline}
                </p>
              )}
            </div>
          </div>

          {/* Actions */}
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
                {isEditMode ? 'save' : 'add_task'}
              </span>
              <span>
                {submitting
                  ? t('auth.submitting')
                  : isEditMode
                  ? t('common.save')
                  : t('common.create')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
