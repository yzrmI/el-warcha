import { useTranslation } from 'react-i18next';
import { useLanguage } from '../context/LanguageContext';
import {
  formatDate,
  getPriorityBadgeClasses,
  getStatusBadgeClasses,
} from '../utils/formatters';

function isTaskOverdue(task) {
  if (!task?.deadline || task.status === 'COMPLETED') return false;
  const normalized =
    typeof task.deadline === 'string' && !task.deadline.includes('T')
      ? `${task.deadline.replace(' ', 'T')}Z`
      : task.deadline;
  const date = new Date(normalized);
  return !Number.isNaN(date.getTime()) && date.getTime() < Date.now();
}

export default function ValidationQueueTab({
  submittedTasks,
  loading,
  error,
  onRetry,
  onReviewTask,
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h2 className="text-base font-bold text-brand-text flex items-center gap-2">
          <span
            className="material-icons text-xl text-status-warning"
            aria-hidden="true"
          >
            fact_check
          </span>
          <span>
            {t('submissions.queue_title')} ({submittedTasks.length})
          </span>
        </h2>
        <p className="text-xs text-brand-muted mt-0.5">
          {t('submissions.queue_subtitle')}
        </p>
      </div>

      {/* Loading / Error / Empty / Queue List */}
      {loading ? (
        <div className="space-y-3 animate-pulse" role="status" aria-live="polite">
          {[1, 2].map((n) => (
            <div
              key={n}
              className="h-24 bg-brand-surface border border-brand-border rounded-xl"
            />
          ))}
        </div>
      ) : error ? (
        <div className="bg-brand-surface border border-red-200 rounded-xl p-6 text-center">
          <span
            className="material-icons text-4xl text-status-danger mb-2"
            aria-hidden="true"
          >
            error_outline
          </span>
          <p className="text-sm font-medium text-brand-text">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary text-white text-sm font-semibold hover:bg-brand-primary-hover transition-colors"
          >
            <span className="material-icons text-base" aria-hidden="true">
              refresh
            </span>
            <span>{t('common.retry')}</span>
          </button>
        </div>
      ) : submittedTasks.length === 0 ? (
        <div className="bg-brand-surface border border-brand-border rounded-xl p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-green-50 text-status-success flex items-center justify-center mx-auto mb-3">
            <span className="material-icons text-3xl" aria-hidden="true">
              task_alt
            </span>
          </div>
          <h3 className="text-base font-bold text-brand-text">
            {t('submissions.queue_empty_title')}
          </h3>
          <p className="text-sm text-brand-muted mt-1 max-w-md mx-auto">
            {t('submissions.queue_empty_description')}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {submittedTasks.map((task) => {
            const overdue = isTaskOverdue(task);

            return (
              <article
                key={task.id}
                className="bg-brand-surface border border-amber-200 rounded-xl p-4 sm:p-5 shadow-sm hover:border-status-warning transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 space-y-2 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onReviewTask?.(task.id)}
                      className="text-left text-base font-bold text-brand-text hover:text-brand-primary transition-colors break-words"
                    >
                      {task.title}
                    </button>

                    <span
                      className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${getStatusBadgeClasses(
                        task.status
                      )}`}
                    >
                      {t(`status.${task.status}`)}
                    </span>

                    <span
                      className={`px-2.5 py-0.5 text-[11px] font-semibold rounded-full border ${getPriorityBadgeClasses(
                        task.priority
                      )}`}
                    >
                      {t(`priority.${task.priority}`)}
                    </span>
                  </div>

                  <div className="flex items-center gap-x-4 gap-y-1.5 flex-wrap text-xs text-brand-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className="material-icons text-sm text-brand-primary"
                        aria-hidden="true"
                      >
                        person
                      </span>
                      <span>
                        {t('workspace.tasks.assigned_to', {
                          name: task.assignee_name,
                        })}
                      </span>
                    </span>

                    {task.mini_project_title && (
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-brand-bg border border-brand-border/80 text-brand-text">
                        <span
                          className="material-icons text-sm text-brand-accent"
                          aria-hidden="true"
                        >
                          account_tree
                        </span>
                        <span>{task.mini_project_title}</span>
                      </span>
                    )}

                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        overdue ? 'text-status-danger' : 'text-brand-muted'
                      }`}
                    >
                      <span className="material-icons text-sm" aria-hidden="true">
                        event
                      </span>
                      <span>
                        {formatDate(task.deadline, language, true)}
                        {overdue ? ` (${t('dashboard.overdue')})` : ''}
                      </span>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onReviewTask?.(task.id)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-status-warning hover:bg-amber-700 text-white text-xs font-semibold shadow-sm transition-colors shrink-0 self-end sm:self-center"
                >
                  <span className="material-icons text-base" aria-hidden="true">
                    fact_check
                  </span>
                  <span>{t('submissions.review_cta')}</span>
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
