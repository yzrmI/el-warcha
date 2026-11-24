import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import ProgressBar from '../components/ProgressBar';
import CreateProjectModal from '../components/CreateProjectModal';
import {
  formatDate,
  getPriorityBadgeClasses,
  getRoleBadgeClasses,
  getStatusBadgeClasses,
} from '../utils/formatters';

function MetricCard({ icon, label, value, accentClass, to }) {
  const content = (
    <div className="bg-brand-surface border border-brand-border rounded-xl p-5 shadow-sm hover:border-brand-accent/60 transition-colors flex items-center gap-4">
      <div
        className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${accentClass}`}
      >
        <span className="material-icons text-2xl" aria-hidden="true">
          {icon}
        </span>
      </div>
      <div className="min-w-0">
        <p className="text-2xl font-bold text-brand-text leading-tight">
          {value}
        </p>
        <p className="text-xs font-medium text-brand-muted mt-0.5 truncate">
          {label}
        </p>
      </div>
    </div>
  );

  return to ? <Link to={to}>{content}</Link> : content;
}

export default function DashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { language } = useLanguage();

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await apiClient.get('/dashboard');
      setDashboard(data);
    } catch (err) {
      setError(getApiErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="space-y-6" role="status" aria-live="polite">
        <div className="h-8 w-56 bg-slate-200 rounded animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-24 bg-brand-surface border border-brand-border rounded-xl animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 bg-brand-surface border border-brand-border rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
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
          onClick={loadDashboard}
          className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary text-white text-sm font-semibold hover:bg-brand-primary-hover transition-colors"
        >
          <span className="material-icons text-base" aria-hidden="true">
            refresh
          </span>
          <span>{t('common.retry')}</span>
        </button>
      </div>
    );
  }

  const metrics = dashboard?.metrics || {};
  const activeProjects = dashboard?.active_projects || [];
  const upcomingDeadlines = dashboard?.upcoming_deadlines || [];
  const pendingValidations = dashboard?.pending_validations || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-brand-text">
            {t('dashboard.welcome', { name: user?.full_name || '' })}
          </h1>
          <p className="text-sm text-brand-muted mt-1">
            {t('dashboard.subtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold shadow-sm transition-colors self-start sm:self-auto"
        >
          <span className="material-icons text-lg" aria-hidden="true">
            add
          </span>
          <span>{t('projects.new_project')}</span>
        </button>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          icon="folder_copy"
          label={t('dashboard.metrics.active_projects')}
          value={metrics.active_projects_count ?? 0}
          accentClass="bg-brand-primary/10 text-brand-primary"
          to="/projects"
        />
        <MetricCard
          icon="assignment"
          label={t('dashboard.metrics.assigned_tasks')}
          value={metrics.assigned_tasks_total ?? 0}
          accentClass="bg-brand-accent/15 text-brand-primary"
        />
        <MetricCard
          icon="fact_check"
          label={t('dashboard.metrics.pending_validations')}
          value={metrics.pending_validations_count ?? 0}
          accentClass="bg-amber-50 text-status-warning"
        />
        <MetricCard
          icon="notifications"
          label={t('dashboard.metrics.unread_notifications')}
          value={metrics.unread_notifications_count ?? 0}
          accentClass="bg-blue-50 text-brand-accent"
          to="/notifications"
        />
      </div>

      {/* Active Projects */}
      <section className="bg-brand-surface border border-brand-border rounded-xl shadow-sm p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <span
              className="material-icons text-xl text-brand-primary"
              aria-hidden="true"
            >
              workspaces
            </span>
            <h2 className="text-base font-bold text-brand-text">
              {t('dashboard.active_projects_title')}
            </h2>
          </div>

          <Link
            to="/projects"
            className="text-xs font-semibold text-brand-accent hover:text-brand-primary inline-flex items-center gap-1 transition-colors"
          >
            <span>{t('dashboard.view_all_projects')}</span>
            <span className="material-icons text-sm" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        </div>

        {activeProjects.length === 0 ? (
          <p className="text-sm text-brand-muted py-6 text-center">
            {t('dashboard.no_active_projects')}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {activeProjects.slice(0, 6).map((project) => (
              <Link
                key={project.id}
                to={`/projects/${project.id}`}
                className="block p-4 rounded-xl border border-brand-border hover:border-brand-accent hover:shadow-sm transition-all bg-brand-bg/40"
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h3 className="text-sm font-bold text-brand-text line-clamp-1">
                    {project.title}
                  </h3>
                  <span
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border shrink-0 ${getRoleBadgeClasses(
                      project.role
                    )}`}
                  >
                    {t(`roles.${project.role}`)}
                  </span>
                </div>

                {project.description && (
                  <p className="text-xs text-brand-muted line-clamp-2 mb-3">
                    {project.description}
                  </p>
                )}

                <ProgressBar
                  percent={project.progress_percent}
                  label={t('projects.tasks_progress', {
                    completed: project.completed_tasks,
                    total: project.total_tasks,
                  })}
                  size="sm"
                />

                <div className="mt-3 pt-2.5 border-t border-brand-border/70 flex items-center gap-1.5 text-xs text-brand-muted">
                  <span className="material-icons text-sm" aria-hidden="true">
                    event
                  </span>
                  <span>
                    {formatDate(project.deadline, language) ||
                      t('common.no_deadline')}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Bottom 2-column grid: Upcoming Deadlines & Pending Validations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Deadlines */}
        <section className="bg-brand-surface border border-brand-border rounded-xl shadow-sm p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-4">
            <span
              className="material-icons text-xl text-brand-primary"
              aria-hidden="true"
            >
              schedule
            </span>
            <h2 className="text-base font-bold text-brand-text">
              {t('dashboard.upcoming_deadlines_title')}
            </h2>
          </div>

          {upcomingDeadlines.length === 0 ? (
            <p className="text-sm text-brand-muted py-6 text-center">
              {t('dashboard.no_upcoming_deadlines')}
            </p>
          ) : (
            <ul className="divide-y divide-brand-border">
              {upcomingDeadlines.map((task) => (
                <li key={task.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/projects/${task.project_id}?tab=tasks&task=${task.id}`}
                    className="flex items-start justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-brand-text group-hover:text-brand-primary truncate">
                        {task.title}
                      </p>
                      <p className="text-xs text-brand-muted truncate mt-0.5">
                        {task.project_title}
                        {task.mini_project_title
                          ? ` • ${task.mini_project_title}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${getPriorityBadgeClasses(
                            task.priority
                          )}`}
                        >
                          {t(`priority.${task.priority}`)}
                        </span>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${getStatusBadgeClasses(
                            task.status
                          )}`}
                        >
                          {t(`status.${task.status}`)}
                        </span>
                      </div>

                      <span
                        className={`text-xs font-medium inline-flex items-center gap-1 ${
                          task.is_overdue
                            ? 'text-status-danger'
                            : 'text-brand-muted'
                        }`}
                      >
                        <span className="material-icons text-sm" aria-hidden="true">
                          event
                        </span>
                        <span>
                          {formatDate(task.deadline, language, true)}
                          {task.is_overdue ? ` (${t('dashboard.overdue')})` : ''}
                        </span>
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Pending Validations (for LEADER projects) */}
        <section className="bg-brand-surface border border-brand-border rounded-xl shadow-sm p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-4">
            <span
              className="material-icons text-xl text-status-warning"
              aria-hidden="true"
            >
              fact_check
            </span>
            <h2 className="text-base font-bold text-brand-text">
              {t('dashboard.pending_validations_title')}
            </h2>
          </div>

          {pendingValidations.length === 0 ? (
            <p className="text-sm text-brand-muted py-6 text-center">
              {t('dashboard.no_pending_validations')}
            </p>
          ) : (
            <ul className="divide-y divide-brand-border">
              {pendingValidations.map((sub) => (
                <li key={sub.id} className="py-3 first:pt-0 last:pb-0">
                  <Link
                    to={`/projects/${sub.project_id}?tab=validations&task=${sub.task_id}`}
                    className="flex items-start justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-brand-text group-hover:text-brand-primary truncate">
                        {sub.task_title}
                      </p>
                      <p className="text-xs text-brand-muted truncate mt-0.5">
                        {sub.project_title} •{' '}
                        {t('dashboard.submitted_by', {
                          name: sub.submitted_by_name,
                        })}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold rounded-full border ${getStatusBadgeClasses(
                          sub.status
                        )}`}
                      >
                        {t(`status.${sub.status}`)}
                      </span>
                      <span className="text-xs text-brand-muted">
                        {formatDate(sub.created_at, language, true)}
                      </span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <CreateProjectModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={() => loadDashboard()}
      />
    </div>
  );
}
