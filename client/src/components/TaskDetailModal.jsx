import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { aiApi } from '../api/ai';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import SubmissionForm from './SubmissionForm';
import {
  formatDate,
  getPriorityBadgeClasses,
  getStatusBadgeClasses,
} from '../utils/formatters';
import {
  downloadSubmissionFile,
  extractFilenameFromPath,
} from '../utils/fileDownload';

function isTaskOverdue(task) {
  if (!task?.deadline || task.status === 'COMPLETED') return false;
  const normalized =
    typeof task.deadline === 'string' && !task.deadline.includes('T')
      ? `${task.deadline.replace(' ', 'T')}Z`
      : task.deadline;
  const date = new Date(normalized);
  return !Number.isNaN(date.getTime()) && date.getTime() < Date.now();
}

export default function TaskDetailModal({
  taskId,
  projectDescription = '',
  isOpen,
  isLeader,
  onClose,
  onTaskUpdated,
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { language } = useLanguage();
  const { showSuccess, showError } = useToast();

  const [task, setTask] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Status toggle & file download states
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);

  // Leader review form state (keyed per submission)
  const [reviewComments, setReviewComments] = useState({});
  const [reviewErrors, setReviewErrors] = useState({});
  const [reviewingId, setReviewingId] = useState(null);

  // AI breakdown & review draft state
  const [breakdown, setBreakdown] = useState(null);
  const [breakdownLoading, setBreakdownLoading] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState({});
  const [draftingReview, setDraftingReview] = useState(null);

  const loadTaskDetails = useCallback(async () => {
    if (!taskId) return;
    setLoading(true);
    setError('');
    try {
      const { data } = await apiClient.get(`/tasks/${taskId}`);
      setTask(data);
    } catch (err) {
      setError(getApiErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [taskId, t]);

  useEffect(() => {
    if (isOpen && taskId) {
      setReviewComments({});
      setReviewErrors({});
      setBreakdown(null);
      setCheckedSteps({});
      loadTaskDetails();
    } else if (!isOpen) {
      setTask(null);
      setError('');
      setBreakdown(null);
      setCheckedSteps({});
    }
  }, [isOpen, taskId, loadTaskDetails]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !reviewingId && !togglingStatus) {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, reviewingId, togglingStatus, onClose]);

  if (!isOpen || !taskId) return null;

  const isAssignee =
    task && Number(task.assignee_id) === Number(user?.id);
  const canToggleStatus =
    isAssignee &&
    (task?.status === 'TODO' || task?.status === 'IN_PROGRESS');
  const canSubmitWork =
    isAssignee &&
    (task?.status === 'TODO' || task?.status === 'IN_PROGRESS');
  const submissions = task?.submissions || [];
  const overdue = isTaskOverdue(task);

  async function handleToggleStatus() {
    if (!task) return;
    const nextStatus = task.status === 'TODO' ? 'IN_PROGRESS' : 'TODO';
    setTogglingStatus(true);
    try {
      await apiClient.patch(`/tasks/${task.id}/status`, { status: nextStatus });
      showSuccess(t('workspace.tasks.status_updated'));
      await loadTaskDetails();
      await onTaskUpdated?.();
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setTogglingStatus(false);
    }
  }

  async function handleWorkSubmitted() {
    await loadTaskDetails();
    await onTaskUpdated?.();
  }

  async function handleDownloadFile(submission) {
    setDownloadingId(submission.id);
    try {
      await downloadSubmissionFile(submission.id, submission.file_path);
    } catch (err) {
      showError(getApiErrorMessage(err, t) || t('submissions.download_error'));
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleReview(submissionId, decision) {
    const comment = (reviewComments[submissionId] || '').trim();

    if (decision === 'REJECTED' && !comment) {
      setReviewErrors((prev) => ({
        ...prev,
        [submissionId]: t('submissions.validation_reject_comment'),
      }));
      return;
    }

    setReviewErrors((prev) => ({ ...prev, [submissionId]: undefined }));
    setReviewingId(submissionId);

    try {
      await apiClient.post(`/submissions/${submissionId}/review`, {
        decision,
        review_comment: comment || null,
      });

      setReviewComments((prev) => ({ ...prev, [submissionId]: '' }));
      showSuccess(
        decision === 'ACCEPTED'
          ? t('submissions.accept_success')
          : t('submissions.reject_success')
      );

      await loadTaskDetails();
      await onTaskUpdated?.();
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setReviewingId(null);
    }
  }

  async function handleGenerateBreakdown() {
    if (!task) return;
    setBreakdownLoading(true);
    try {
      const data = await aiApi.breakdownTask({
        title: task.title,
        description: task.description || '',
        projectContext: projectDescription,
        lang: language === 'fr' ? 'fr' : 'en',
      });
      setBreakdown(data);
      setCheckedSteps({});
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setBreakdownLoading(false);
    }
  }

  async function handleDraftReview(submission, decision) {
    if (!task) return;
    setDraftingReview({ id: submission.id, decision });
    try {
      const { text } = await aiApi.draftReviewFeedback({
        taskTitle: task.title,
        submissionNotes: submission.comment || '',
        decision,
        leaderNotes: reviewComments[submission.id] || '',
        lang: language === 'fr' ? 'fr' : 'en',
      });
      if (text) {
        setReviewComments((prev) => ({ ...prev, [submission.id]: text }));
        setReviewErrors((prev) => ({ ...prev, [submission.id]: undefined }));
      }
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setDraftingReview(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/55"
      onClick={() => !reviewingId && !togglingStatus && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="task-detail-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[92vh] flex flex-col bg-brand-surface border border-brand-border rounded-xl shadow-2xl overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-brand-border flex items-start justify-between gap-3 shrink-0 bg-brand-surface">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-muted">
              {t('submissions.detail_modal_title')}
            </p>
            <h2
              id="task-detail-modal-title"
              className="text-lg sm:text-xl font-bold text-brand-text break-words mt-0.5"
            >
              {task ? task.title : t('app.loading')}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(reviewingId) || togglingStatus}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-brand-muted hover:text-brand-text hover:bg-brand-bg transition-colors shrink-0"
          >
            <span className="material-icons text-xl" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {loading ? (
            <div className="space-y-4 animate-pulse" role="status" aria-live="polite">
              <div className="h-6 w-2/3 bg-slate-200 rounded" />
              <div className="h-20 bg-slate-100 rounded-xl" />
              <div className="h-36 bg-slate-100 rounded-xl" />
            </div>
          ) : error || !task ? (
            <div className="text-center py-8">
              <span
                className="material-icons text-4xl text-status-danger mb-2"
                aria-hidden="true"
              >
                error_outline
              </span>
              <p className="text-sm font-medium text-brand-text">{error}</p>
              <button
                type="button"
                onClick={loadTaskDetails}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary text-white text-xs font-semibold hover:bg-brand-primary-hover transition-colors"
              >
                <span className="material-icons text-base" aria-hidden="true">
                  refresh
                </span>
                <span>{t('common.retry')}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Task Metadata & Quick Assignee Status Toggle */}
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${getStatusBadgeClasses(
                        task.status
                      )}`}
                    >
                      {t(`status.${task.status}`)}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${getPriorityBadgeClasses(
                        task.priority
                      )}`}
                    >
                      {t(`priority.${task.priority}`)}
                    </span>
                    {task.mini_project_title && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium rounded-full bg-brand-bg border border-brand-border text-brand-text">
                        <span
                          className="material-icons text-sm text-brand-accent"
                          aria-hidden="true"
                        >
                          account_tree
                        </span>
                        <span>{task.mini_project_title}</span>
                      </span>
                    )}
                  </div>

                  {canToggleStatus && (
                    <button
                      type="button"
                      onClick={handleToggleStatus}
                      disabled={togglingStatus}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 ${
                        task.status === 'TODO'
                          ? 'bg-brand-accent hover:bg-brand-accent-hover text-white'
                          : 'border border-brand-border text-brand-text hover:bg-brand-bg'
                      }`}
                    >
                      <span className="material-icons text-base" aria-hidden="true">
                        {task.status === 'TODO' ? 'play_arrow' : 'undo'}
                      </span>
                      <span>
                        {task.status === 'TODO'
                          ? t('workspace.tasks.start_task')
                          : t('workspace.tasks.move_to_todo')}
                      </span>
                    </button>
                  )}
                </div>

                {/* Assignee & Deadline Info Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-brand-bg/80 border border-brand-border/80 rounded-xl p-3.5 text-xs">
                  <div className="flex items-center gap-2 text-brand-text">
                    <span
                      className="material-icons text-base text-brand-primary"
                      aria-hidden="true"
                    >
                      person
                    </span>
                    <span className="font-medium">
                      {t('workspace.tasks.assigned_to', {
                        name: task.assignee_name,
                      })}
                    </span>
                  </div>

                  <div
                    className={`flex items-center gap-2 font-medium ${
                      overdue ? 'text-status-danger' : 'text-brand-text'
                    }`}
                  >
                    <span className="material-icons text-base" aria-hidden="true">
                      event
                    </span>
                    <span>
                      {t('projects.deadline_label')}:{' '}
                      {formatDate(task.deadline, language, true)}
                      {overdue ? ` (${t('dashboard.overdue')})` : ''}
                    </span>
                  </div>
                </div>

                {/* Description */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-brand-muted">
                      {t('submissions.description_label')}
                    </h3>
                    <button
                      type="button"
                      onClick={handleGenerateBreakdown}
                      disabled={breakdownLoading}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-brand-accent/30 bg-blue-50 hover:bg-blue-100/70 text-brand-accent text-xs font-semibold disabled:opacity-60 transition-colors"
                    >
                      <span className="material-icons text-sm" aria-hidden="true">
                        auto_awesome
                      </span>
                      <span>
                        {breakdownLoading
                          ? t('ai.generating')
                          : t('ai.breakdown_button')}
                      </span>
                    </button>
                  </div>
                  <p className="text-sm text-brand-text whitespace-pre-wrap leading-relaxed">
                    {task.description || t('submissions.no_description')}
                  </p>
                </div>

                {/* AI Task Breakdown & Acceptance Criteria */}
                {breakdown && (
                  <div className="rounded-xl border border-brand-accent/30 bg-white p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold uppercase tracking-wide text-brand-accent flex items-center gap-1.5">
                        <span className="material-icons text-base" aria-hidden="true">
                          checklist
                        </span>
                        <span>{t('ai.breakdown_title')}</span>
                      </h4>
                      <button
                        type="button"
                        onClick={() => setBreakdown(null)}
                        aria-label={t('common.close')}
                        className="text-xs text-brand-muted hover:text-brand-text"
                      >
                        <span className="material-icons text-base" aria-hidden="true">
                          close
                        </span>
                      </button>
                    </div>

                    {breakdown.checklist?.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-semibold text-brand-text">
                          {t('ai.breakdown_steps')}
                        </p>
                        <ul className="space-y-1.5">
                          {breakdown.checklist.map((step, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm">
                              <input
                                type="checkbox"
                                checked={Boolean(checkedSteps[idx])}
                                onChange={(e) =>
                                  setCheckedSteps((prev) => ({
                                    ...prev,
                                    [idx]: e.target.checked,
                                  }))
                                }
                                className="mt-1 h-4 w-4 rounded border-brand-border text-brand-primary focus:ring-brand-accent"
                              />
                              <span
                                className={
                                  checkedSteps[idx]
                                    ? 'line-through text-brand-muted'
                                    : 'text-brand-text'
                                }
                              >
                                {step}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {breakdown.acceptance_criteria?.length > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-brand-border/60">
                        <p className="text-xs font-semibold text-brand-text">
                          {t('ai.acceptance_criteria')}
                        </p>
                        <ul className="list-disc list-inside space-y-1 text-xs sm:text-sm text-brand-muted">
                          {breakdown.acceptance_criteria.map((criterion, idx) => (
                            <li key={idx}>{criterion}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Status Banners */}
              {task.status === 'SUBMITTED' && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs sm:text-sm font-medium text-status-warning flex items-center gap-2.5">
                  <span className="material-icons text-lg shrink-0" aria-hidden="true">
                    hourglass_top
                  </span>
                  <span>{t('submissions.awaiting_review_banner')}</span>
                </div>
              )}

              {task.status === 'COMPLETED' && (
                <div className="rounded-xl bg-green-50 border border-green-200 px-4 py-3 text-xs sm:text-sm font-medium text-status-success flex items-center gap-2.5">
                  <span className="material-icons text-lg shrink-0" aria-hidden="true">
                    verified
                  </span>
                  <span>{t('submissions.completed_banner')}</span>
                </div>
              )}

              {/* Member Work Submission Form (ASSIGNEE only when TODO or IN_PROGRESS) */}
              {canSubmitWork && (
                <SubmissionForm
                  taskId={task.id}
                  onSubmitted={handleWorkSubmitted}
                />
              )}

              {/* Chronological Submission & Review History Timeline */}
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <span
                    className="material-icons text-lg text-brand-primary"
                    aria-hidden="true"
                  >
                    history
                  </span>
                  <h3 className="text-sm font-bold text-brand-text">
                    {t('submissions.history_title')} ({submissions.length})
                  </h3>
                </div>

                {submissions.length === 0 ? (
                  <p className="text-sm text-brand-muted bg-brand-bg/50 border border-brand-border rounded-xl p-5 text-center">
                    {t('submissions.history_empty')}
                  </p>
                ) : (
                  <ol className="space-y-4">
                    {submissions.map((sub, index) => {
                      const isPending = sub.status === 'PENDING';
                      const isReviewingThis = reviewingId === sub.id;
                      const isDownloadingThis = downloadingId === sub.id;
                      const reviewError = reviewErrors[sub.id];

                      return (
                        <li
                          key={sub.id}
                          className={`rounded-xl border p-4 sm:p-5 space-y-3.5 ${
                            isPending
                              ? 'border-amber-300 bg-amber-50/30'
                              : 'border-brand-border bg-brand-surface'
                          }`}
                        >
                          {/* Attempt Header */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="text-xs font-bold text-brand-primary uppercase tracking-wide">
                                {t('submissions.attempt_label', {
                                  number: index + 1,
                                })}
                              </span>
                              <p className="text-xs text-brand-muted mt-0.5">
                                {t('submissions.submitted_on', {
                                  name: sub.submitted_by_name,
                                  date: formatDate(sub.created_at, language, true) || '',
                                })}
                              </p>
                            </div>

                            <span
                              className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${getStatusBadgeClasses(
                                sub.status
                              )}`}
                            >
                              {t(`status.${sub.status}`)}
                            </span>
                          </div>

                          {/* Submission Content: Comment, Link, File */}
                          {sub.comment && (
                            <p className="text-sm text-brand-text whitespace-pre-wrap leading-relaxed bg-white border border-brand-border/80 rounded-lg p-3">
                              {sub.comment}
                            </p>
                          )}

                          {(sub.link_url || sub.file_path) && (
                            <div className="flex flex-wrap items-center gap-2.5">
                              {sub.link_url && (
                                <a
                                  href={sub.link_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border bg-white text-xs font-semibold text-brand-accent hover:text-brand-primary hover:border-brand-accent transition-colors"
                                >
                                  <span
                                    className="material-icons text-base"
                                    aria-hidden="true"
                                  >
                                    open_in_new
                                  </span>
                                  <span>{t('submissions.open_link')}</span>
                                </a>
                              )}

                              {sub.file_path && (
                                <button
                                  type="button"
                                  onClick={() => handleDownloadFile(sub)}
                                  disabled={isDownloadingThis}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border bg-white text-xs font-semibold text-brand-primary hover:bg-brand-bg disabled:opacity-60 transition-colors"
                                >
                                  <span
                                    className="material-icons text-base"
                                    aria-hidden="true"
                                  >
                                    download
                                  </span>
                                  <span className="max-w-[220px] truncate">
                                    {isDownloadingThis
                                      ? t('submissions.downloading_file')
                                      : extractFilenameFromPath(sub.file_path)}
                                  </span>
                                </button>
                              )}
                            </div>
                          )}

                          {/* Existing Leader Review Feedback (ACCEPTED or REJECTED) */}
                          {!isPending && (
                            <div
                              className={`rounded-lg border p-3.5 space-y-1.5 ${
                                sub.status === 'ACCEPTED'
                                  ? 'bg-green-50/70 border-green-200'
                                  : 'bg-red-50/70 border-red-200'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-xs font-bold">
                                <span
                                  className={`material-icons text-base ${
                                    sub.status === 'ACCEPTED'
                                      ? 'text-status-success'
                                      : 'text-status-danger'
                                  }`}
                                  aria-hidden="true"
                                >
                                  {sub.status === 'ACCEPTED'
                                    ? 'check_circle'
                                    : 'cancel'}
                                </span>
                                <span className="text-brand-text">
                                  {t('submissions.leader_feedback')}
                                </span>
                              </div>

                              {sub.review_comment && (
                                <p className="text-sm text-brand-text whitespace-pre-wrap">
                                  {sub.review_comment}
                                </p>
                              )}

                              <p className="text-[11px] text-brand-muted">
                                {t('submissions.reviewed_by', {
                                  name: sub.reviewed_by_name || '',
                                  date: formatDate(sub.reviewed_at, language, true) || '',
                                })}
                              </p>
                            </div>
                          )}

                          {/* Leader Review Action Panel (LEADER only on PENDING submissions) */}
                          {isLeader && isPending && (
                            <div className="pt-3 border-t border-amber-200 space-y-3">
                              <h4 className="text-xs font-bold text-brand-primary uppercase tracking-wide flex items-center gap-1.5">
                                <span
                                  className="material-icons text-base"
                                  aria-hidden="true"
                                >
                                  fact_check
                                </span>
                                <span>{t('submissions.review_panel_title')}</span>
                              </h4>

                              <div>
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                                  <label
                                    htmlFor={`review-comment-${sub.id}`}
                                    className="block text-xs font-medium text-brand-text"
                                  >
                                    {t('submissions.review_comment_label')}
                                  </label>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={Boolean(draftingReview) || isReviewingThis}
                                      onClick={() => handleDraftReview(sub, 'ACCEPTED')}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-green-200 bg-green-50 hover:bg-green-100/70 text-status-success text-[11px] font-semibold disabled:opacity-60 transition-colors"
                                    >
                                      <span className="material-icons text-xs" aria-hidden="true">
                                        auto_awesome
                                      </span>
                                      <span>
                                        {draftingReview?.id === sub.id &&
                                        draftingReview?.decision === 'ACCEPTED'
                                          ? t('ai.generating')
                                          : t('ai.draft_accept')}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={Boolean(draftingReview) || isReviewingThis}
                                      onClick={() => handleDraftReview(sub, 'REJECTED')}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-brand-accent/30 bg-blue-50 hover:bg-blue-100/70 text-brand-accent text-[11px] font-semibold disabled:opacity-60 transition-colors"
                                    >
                                      <span className="material-icons text-xs" aria-hidden="true">
                                        auto_awesome
                                      </span>
                                      <span>
                                        {draftingReview?.id === sub.id &&
                                        draftingReview?.decision === 'REJECTED'
                                          ? t('ai.generating')
                                          : t('ai.draft_reject')}
                                      </span>
                                    </button>
                                  </div>
                                </div>
                                <textarea
                                  id={`review-comment-${sub.id}`}
                                  rows={2}
                                  value={reviewComments[sub.id] || ''}
                                  onChange={(e) => {
                                    setReviewComments((prev) => ({
                                      ...prev,
                                      [sub.id]: e.target.value,
                                    }));
                                    if (reviewError) {
                                      setReviewErrors((prev) => ({
                                        ...prev,
                                        [sub.id]: undefined,
                                      }));
                                    }
                                  }}
                                  placeholder={t(
                                    'submissions.review_comment_placeholder'
                                  )}
                                  aria-invalid={Boolean(reviewError)}
                                  className={`w-full px-3 py-2 rounded-lg border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent resize-y ${
                                    reviewError
                                      ? 'border-status-danger'
                                      : 'border-brand-border'
                                  }`}
                                />
                                {reviewError && (
                                  <p
                                    className="mt-1 text-xs text-status-danger"
                                    role="alert"
                                  >
                                    {reviewError}
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center justify-end gap-2.5">
                                <button
                                  type="button"
                                  disabled={isReviewingThis}
                                  onClick={() => handleReview(sub.id, 'REJECTED')}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-300 bg-white hover:bg-red-50 disabled:opacity-60 text-status-danger text-xs font-semibold transition-colors"
                                >
                                  <span
                                    className="material-icons text-base"
                                    aria-hidden="true"
                                  >
                                    cancel
                                  </span>
                                  <span>
                                    {isReviewingThis
                                      ? t('submissions.reviewing')
                                      : t('submissions.reject_button')}
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  disabled={isReviewingThis}
                                  onClick={() => handleReview(sub.id, 'ACCEPTED')}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-status-success hover:bg-green-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors"
                                >
                                  <span
                                    className="material-icons text-base"
                                    aria-hidden="true"
                                  >
                                    check_circle
                                  </span>
                                  <span>
                                    {isReviewingThis
                                      ? t('submissions.reviewing')
                                      : t('submissions.accept_button')}
                                  </span>
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
