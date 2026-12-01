import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import TaskModal from './TaskModal';
import TaskDetailModal from './TaskDetailModal';
import AiTaskSuggestionsModal from './AiTaskSuggestionsModal';
import TaskKanbanView from './TaskKanbanView';
import TaskCalendarView from './TaskCalendarView';
import {
  formatDate,
  getPriorityBadgeClasses,
  getStatusBadgeClasses,
} from '../utils/formatters';

const STATUS_OPTIONS = ['TODO', 'IN_PROGRESS', 'SUBMITTED', 'COMPLETED'];

function isTaskOverdue(task) {
  if (!task?.deadline || task.status === 'COMPLETED') return false;
  const normalized =
    typeof task.deadline === 'string' && !task.deadline.includes('T')
      ? `${task.deadline.replace(' ', 'T')}Z`
      : task.deadline;
  const date = new Date(normalized);
  return !Number.isNaN(date.getTime()) && date.getTime() < Date.now();
}

export default function TasksTab({
  projectId,
  projectDescription = '',
  members,
  miniProjects,
  isLeader,
  miniProjectFilter,
  onMiniProjectFilterChange,
  onTasksChanged,
  refreshKey = 0,
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { language } = useLanguage();
  const { showSuccess, showError } = useToast();

  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Filter state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Modal / action state
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'kanban' | 'calendar'
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [isAiSuggestOpen, setIsAiSuggestOpen] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [taskToDelete, setTaskToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingTaskId, setTogglingTaskId] = useState(null);
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (miniProjectFilter) params.mini_project_id = miniProjectFilter;
      if (assigneeFilter) params.assignee_id = assigneeFilter;
      if (statusFilter) params.status = statusFilter;
      if (debouncedSearch) params.search = debouncedSearch;

      const { data } = await apiClient.get(`/projects/${projectId}/tasks`, {
        params,
      });
      setTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(getApiErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [
    projectId,
    miniProjectFilter,
    assigneeFilter,
    statusFilter,
    debouncedSearch,
    t,
  ]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks, refreshKey]);

  const hasActiveFilters = Boolean(
    miniProjectFilter || assigneeFilter || statusFilter || searchInput.trim()
  );

  function handleResetFilters() {
    setSearchInput('');
    setDebouncedSearch('');
    setAssigneeFilter('');
    setStatusFilter('');
    onMiniProjectFilterChange?.('');
  }

  function handleOpenCreate() {
    setEditingTask(null);
    setIsTaskModalOpen(true);
  }

  function handleOpenEdit(task) {
    setEditingTask(task);
    setIsTaskModalOpen(true);
  }

  async function handleTaskSaved() {
    await loadTasks();
    await onTasksChanged?.();
  }

  async function handleToggleStatus(task, explicitStatus = null) {
    const nextStatus =
      explicitStatus || (task.status === 'TODO' ? 'IN_PROGRESS' : 'TODO');
    setTogglingTaskId(task.id);
    try {
      const { data } = await apiClient.patch(`/tasks/${task.id}/status`, {
        status: nextStatus,
      });
      setTasks((prev) =>
        prev.map((item) => (item.id === task.id ? data : item))
      );
      showSuccess(t('workspace.tasks.status_updated'));
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setTogglingTaskId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!taskToDelete) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/tasks/${taskToDelete.id}`);
      showSuccess(t('workspace.tasks.delete_success'));
      setTaskToDelete(null);
      await loadTasks();
      await onTasksChanged?.();
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-brand-text">
            {t('workspace.tasks.title')} ({tasks.length})
          </h2>
          <p className="text-xs text-brand-muted mt-0.5">
            {t('workspace.tasks.subtitle')}
          </p>
        </div>

        {isLeader && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setIsAiSuggestOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-brand-accent/30 bg-blue-50 hover:bg-blue-100/70 text-brand-accent text-xs font-semibold shadow-sm transition-colors"
            >
              <span className="material-icons text-base" aria-hidden="true">
                auto_awesome
              </span>
              <span>{t('ai.suggest_button')}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenCreate}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <span className="material-icons text-base" aria-hidden="true">
                add_task
              </span>
              <span>{t('workspace.tasks.new_button')}</span>
            </button>
          </div>
        )}
      </div>

      {/* Filters Toolbar */}
      <div className="bg-brand-surface border border-brand-border rounded-xl p-4 shadow-sm space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Keyword Search */}
          <div className="relative">
            <span
              className="material-icons text-lg text-brand-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t('workspace.tasks.search_placeholder')}
              aria-label={t('common.search')}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-brand-border text-xs sm:text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
            />
          </div>

          {/* Mini-Project Filter */}
          <div>
            <label htmlFor="tasks-filter-mp" className="sr-only">
              {t('workspace.tasks.filter_mini_project')}
            </label>
            <select
              id="tasks-filter-mp"
              value={miniProjectFilter}
              onChange={(e) => onMiniProjectFilterChange?.(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-brand-border text-xs sm:text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
            >
              <option value="">{t('workspace.tasks.all_mini_projects')}</option>
              {miniProjects.map((mp) => (
                <option key={mp.id} value={String(mp.id)}>
                  {mp.title}
                </option>
              ))}
            </select>
          </div>

          {/* Assignee Filter */}
          <div>
            <label htmlFor="tasks-filter-assignee" className="sr-only">
              {t('workspace.tasks.filter_assignee')}
            </label>
            <select
              id="tasks-filter-assignee"
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-brand-border text-xs sm:text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
            >
              <option value="">{t('workspace.tasks.all_assignees')}</option>
              {members.map((member) => (
                <option key={member.user_id} value={String(member.user_id)}>
                  {member.full_name}
                </option>
              ))}
            </select>
          </div>

          {/* Status Filter */}
          <div>
            <label htmlFor="tasks-filter-status" className="sr-only">
              {t('workspace.tasks.filter_status')}
            </label>
            <select
              id="tasks-filter-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-brand-border text-xs sm:text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
            >
              <option value="">{t('workspace.tasks.all_statuses')}</option>
              {STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {t(`status.${st}`)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {/* 3-way view mode toggle */}
          <div
            role="group"
            aria-label={t('workspace.tasks.view_mode_label')}
            className="inline-flex items-center rounded-lg border border-brand-border bg-brand-bg p-0.5"
          >
            {[
              { id: 'list', icon: 'view_list', label: t('workspace.tasks.views.list') },
              { id: 'kanban', icon: 'view_kanban', label: t('workspace.tasks.views.kanban') },
              { id: 'calendar', icon: 'calendar_month', label: t('workspace.tasks.views.calendar') },
            ].map((item) => {
              const active = viewMode === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setViewMode(item.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-brand-surface text-brand-primary shadow-sm'
                      : 'text-brand-muted hover:text-brand-text'
                  }`}
                >
                  <span className="material-icons text-sm" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-accent hover:text-brand-primary transition-colors"
            >
              <span className="material-icons text-sm" aria-hidden="true">
                filter_alt_off
              </span>
              <span>{t('workspace.tasks.reset_filters')}</span>
            </button>
          )}
        </div>
      </div>

      {/* Tasks Content */}
      {loading ? (
        <div className="space-y-3 animate-pulse" role="status" aria-live="polite">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-28 bg-brand-surface border border-brand-border rounded-xl"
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
            onClick={loadTasks}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary text-white text-sm font-semibold hover:bg-brand-primary-hover transition-colors"
          >
            <span className="material-icons text-base" aria-hidden="true">
              refresh
            </span>
            <span>{t('common.retry')}</span>
          </button>
        </div>
      ) : tasks.length === 0 ? (
        <div className="bg-brand-surface border border-brand-border rounded-xl p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto mb-3">
            <span className="material-icons text-3xl" aria-hidden="true">
              checklist
            </span>
          </div>
          <h3 className="text-base font-bold text-brand-text">
            {t('workspace.tasks.empty_title')}
          </h3>
          <p className="text-sm text-brand-muted mt-1 max-w-md mx-auto">
            {hasActiveFilters
              ? t('workspace.tasks.empty_filtered')
              : isLeader
              ? t('workspace.tasks.empty_description_leader')
              : t('workspace.tasks.empty_description_member')}
          </p>
          {isLeader && !hasActiveFilters && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="mt-5 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold transition-colors"
            >
              <span className="material-icons text-lg" aria-hidden="true">
                add_task
              </span>
              <span>{t('workspace.tasks.new_button')}</span>
            </button>
          )}
        </div>
      ) : viewMode === 'kanban' ? (
        <TaskKanbanView
          tasks={tasks}
          currentUserId={user?.id}
          language={language}
          onStatusChange={handleToggleStatus}
          onSelectTask={setSelectedTaskId}
        />
      ) : viewMode === 'calendar' ? (
        <TaskCalendarView
          tasks={tasks}
          language={language}
          onSelectTask={setSelectedTaskId}
        />
      ) : (
        <div className="space-y-3">
          {tasks.map((task) => {
            const isAssignee = Number(task.assignee_id) === Number(user?.id);
            const canToggleStatus =
              isAssignee &&
              (task.status === 'TODO' || task.status === 'IN_PROGRESS');
            const overdue = isTaskOverdue(task);
            const isToggling = togglingTaskId === task.id;

            return (
              <article
                key={task.id}
                className="bg-brand-surface border border-brand-border rounded-xl p-4 sm:p-5 shadow-sm hover:border-brand-accent/70 transition-colors"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  {/* Left: Title, badges, description, metadata */}
                  <div className="min-w-0 space-y-2 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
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

                    {task.description && (
                      <p className="text-sm text-brand-muted line-clamp-2">
                        {task.description}
                      </p>
                    )}

                    <div className="flex items-center gap-x-4 gap-y-1.5 flex-wrap text-xs text-brand-muted pt-1">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="material-icons text-sm text-brand-primary" aria-hidden="true">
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
                          <span className="material-icons text-sm text-brand-accent" aria-hidden="true">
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

                  {/* Right: Assignee status toggle + Leader edit/delete */}
                  <div className="flex items-center gap-2 flex-wrap shrink-0 self-end lg:self-center">
                    {canToggleStatus && (
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(task)}
                        disabled={isToggling}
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

                    {isLeader && task.status === 'SUBMITTED' ? (
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-status-warning hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
                      >
                        <span className="material-icons text-base" aria-hidden="true">
                          fact_check
                        </span>
                        <span>{t('submissions.review_cta')}</span>
                      </button>
                    ) : isAssignee &&
                      (task.status === 'TODO' || task.status === 'IN_PROGRESS') ? (
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-semibold transition-colors"
                      >
                        <span className="material-icons text-base" aria-hidden="true">
                          upload_file
                        </span>
                        <span>{t('submissions.submit_work_cta')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(task.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border text-brand-text hover:bg-brand-bg text-xs font-semibold transition-colors"
                      >
                        <span className="material-icons text-base text-brand-primary" aria-hidden="true">
                          visibility
                        </span>
                        <span>{t('submissions.open_details')}</span>
                      </button>
                    )}

                    {isLeader && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleOpenEdit(task)}
                          aria-label={`${t('common.edit')} ${task.title}`}
                          title={t('common.edit')}
                          className="p-2 rounded-lg border border-brand-border text-brand-muted hover:text-brand-primary hover:bg-brand-bg transition-colors"
                        >
                          <span className="material-icons text-lg" aria-hidden="true">
                            edit
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTaskToDelete(task)}
                          aria-label={`${t('common.delete')} ${task.title}`}
                          title={t('common.delete')}
                          className="p-2 rounded-lg border border-red-200 text-status-danger hover:bg-red-50 transition-colors"
                        >
                          <span className="material-icons text-lg" aria-hidden="true">
                            delete_outline
                          </span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit / Reassign Task Modal */}
      <TaskModal
        isOpen={isTaskModalOpen}
        projectId={projectId}
        projectDescription={projectDescription}
        members={members}
        miniProjects={miniProjects}
        task={editingTask}
        defaultMiniProjectId={miniProjectFilter}
        onClose={() => setIsTaskModalOpen(false)}
        onSaved={handleTaskSaved}
      />

      {/* AI Task Suggestions Modal (LEADER only) */}
      <AiTaskSuggestionsModal
        isOpen={isAiSuggestOpen}
        projectId={projectId}
        members={members}
        miniProjects={miniProjects}
        defaultMiniProjectId={miniProjectFilter}
        onClose={() => setIsAiSuggestOpen(false)}
        onTasksCreated={handleTaskSaved}
      />

      {/* Task Detail, Submission & Leader Review Modal */}
      <TaskDetailModal
        taskId={selectedTaskId}
        projectDescription={projectDescription}
        isOpen={Boolean(selectedTaskId)}
        isLeader={isLeader}
        onClose={() => setSelectedTaskId(null)}
        onTaskUpdated={handleTaskSaved}
      />

      {/* Delete Task Confirmation Modal */}
      {taskToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          onClick={() => !deleting && setTaskToDelete(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-task-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-brand-surface border border-brand-border rounded-xl shadow-xl p-6 space-y-4"
          >
            <h3
              id="delete-task-dialog-title"
              className="text-lg font-bold text-brand-text"
            >
              {t('workspace.tasks.delete_confirm_title')}
            </h3>
            <p className="text-sm text-brand-muted">
              {t('workspace.tasks.delete_confirm_message', {
                title: taskToDelete.title,
              })}
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setTaskToDelete(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-lg border border-brand-border text-sm font-medium text-brand-text hover:bg-brand-bg transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="px-4 py-2 rounded-lg bg-status-danger hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {deleting ? t('auth.submitting') : t('common.delete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
