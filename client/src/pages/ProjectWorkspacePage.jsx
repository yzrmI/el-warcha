import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { useRealtime } from '../hooks/useRealtime';
import ProgressBar from '../components/ProgressBar';
import EditProjectModal from '../components/EditProjectModal';
import InviteMemberModal from '../components/InviteMemberModal';
import MembersTab from '../components/MembersTab';
import MiniProjectsTab from '../components/MiniProjectsTab';
import TasksTab from '../components/TasksTab';
import ValidationQueueTab from '../components/ValidationQueueTab';
import TaskDetailModal from '../components/TaskDetailModal';
import {
  formatDate,
  getRoleBadgeClasses,
  getStatusBadgeClasses,
} from '../utils/formatters';

const VALID_TABS = ['tasks', 'mini-projects', 'members', 'validations'];

export default function ProjectWorkspacePage() {
  const { projectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { t } = useTranslation();
  const { token } = useAuth();
  const { language } = useLanguage();
  const { showSuccess, showError } = useToast();
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Leader validation queue state
  const [submittedTasks, setSubmittedTasks] = useState([]);
  const [loadingSubmitted, setLoadingSubmitted] = useState(false);
  const [submittedError, setSubmittedError] = useState('');

  // Modal & refresh states
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [invitationsRefreshKey, setInvitationsRefreshKey] = useState(0);
  const [tasksRefreshKey, setTasksRefreshKey] = useState(0);

  const isLeader = project?.role === 'LEADER';
  const tabParam = searchParams.get('tab');
  const activeTab =
    tabParam === 'validations' && !isLeader
      ? 'tasks'
      : VALID_TABS.includes(tabParam)
      ? tabParam
      : 'tasks';
  const miniProjectFilter = searchParams.get('mini_project_id') || '';

  // Support URL deep-links like /projects/:projectId?tab=validations&task=42
  const rawTaskParam = Number(searchParams.get('task'));
  const deepLinkTaskId =
    Number.isInteger(rawTaskParam) && rawTaskParam > 0 ? rawTaskParam : null;

  const loadProject = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const { data } = await apiClient.get(`/projects/${projectId}`);
      setProject(data);
    } catch (err) {
      if (!silent) setError(getApiErrorMessage(err, t));
    } finally {
      if (!silent) setLoading(false);
    }
  }, [projectId, t]);

  const loadSubmittedTasks = useCallback(async () => {
    if (!projectId) return;
    setLoadingSubmitted(true);
    setSubmittedError('');
    try {
      const { data } = await apiClient.get(`/projects/${projectId}/tasks`, {
        params: { status: 'SUBMITTED' },
      });
      setSubmittedTasks(Array.isArray(data) ? data : []);
    } catch (err) {
      setSubmittedError(getApiErrorMessage(err, t));
    } finally {
      setLoadingSubmitted(false);
    }
  }, [projectId, t]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  useEffect(() => {
    if (isLeader) {
      loadSubmittedTasks();
    } else {
      setSubmittedTasks([]);
    }
  }, [isLeader, loadSubmittedTasks, tasksRefreshKey]);

  const handleRefreshWorkspace = useCallback(async () => {
    await loadProject(true);
    setTasksRefreshKey((k) => k + 1);
  }, [loadProject]);

  useRealtime({
    token,
    projectId: project?.id || null,
    onWorkspaceUpdate: handleRefreshWorkspace,
  });

  function handleSelectTab(tab) {
    setSearchParams({ tab }, { replace: true });
  }

  function handleViewMiniProjectTasks(miniProjectId) {
    setSearchParams(
      { tab: 'tasks', mini_project_id: String(miniProjectId) },
      { replace: true }
    );
  }

  function handleMiniProjectFilterChange(nextMiniProjectId) {
    if (nextMiniProjectId) {
      setSearchParams(
        { tab: 'tasks', mini_project_id: String(nextMiniProjectId) },
        { replace: true }
      );
    } else {
      setSearchParams({ tab: 'tasks' }, { replace: true });
    }
  }

  function handleOpenTaskDeepLink(taskId) {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('task', String(taskId));
    setSearchParams(nextParams, { replace: true });
  }

  function handleCloseTaskDeepLink() {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('task');
    setSearchParams(nextParams, { replace: true });
  }

  async function handleDeleteProject() {
    setDeleting(true);
    try {
      await apiClient.delete(`/projects/${projectId}`);
      showSuccess(t('workspace.delete_success'));
      navigate('/projects', { replace: true });
    } catch (err) {
      showError(getApiErrorMessage(err, t));
      setDeleting(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-5 animate-pulse" role="status" aria-live="polite">
        <div className="h-5 w-36 bg-slate-200 rounded" />
        <div className="h-40 bg-brand-surface border border-brand-border rounded-xl" />
        <div className="h-64 bg-brand-surface border border-brand-border rounded-xl" />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="bg-brand-surface border border-red-200 rounded-xl p-8 text-center">
        <span
          className="material-icons text-4xl text-status-danger mb-2"
          aria-hidden="true"
        >
          error_outline
        </span>
        <p className="text-sm font-medium text-brand-text">{error}</p>
        <div className="mt-5 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={loadProject}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-brand-border text-sm font-medium text-brand-text hover:bg-brand-bg transition-colors"
          >
            <span className="material-icons text-base" aria-hidden="true">
              refresh
            </span>
            <span>{t('common.retry')}</span>
          </button>
          <Link
            to="/projects"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold transition-colors"
          >
            <span className="material-icons text-base" aria-hidden="true">
              arrow_back
            </span>
            <span>{t('workspace.back_to_projects')}</span>
          </Link>
        </div>
      </div>
    );
  }

  const members = project.members || [];
  const miniProjects = project.mini_projects || [];

  const tabs = [
    {
      id: 'tasks',
      icon: 'checklist',
      label: t('workspace.tabs.tasks'),
      count: project.total_tasks,
    },
    {
      id: 'mini-projects',
      icon: 'account_tree',
      label: t('workspace.tabs.mini_projects'),
      count: miniProjects.length,
    },
    ...(isLeader
      ? [
          {
            id: 'validations',
            icon: 'fact_check',
            label: t('workspace.tabs.validations'),
            count: submittedTasks.length,
            highlight: submittedTasks.length > 0,
          },
        ]
      : []),
    {
      id: 'members',
      icon: 'group',
      label: t('workspace.tabs.members'),
      count: members.length,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div>
        <Link
          to="/projects"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-muted hover:text-brand-primary transition-colors"
        >
          <span className="material-icons text-base" aria-hidden="true">
            arrow_back
          </span>
          <span>{t('workspace.back_to_projects')}</span>
        </Link>
      </div>

      {/* Role-Aware Project Header Card */}
      <section className="bg-brand-surface border border-brand-border rounded-xl shadow-sm p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="min-w-0 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold text-brand-text break-words">
                {project.title}
              </h1>
              <span
                className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${getRoleBadgeClasses(
                  project.role
                )}`}
              >
                {t(`roles.${project.role}`)}
              </span>
              <span
                className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${getStatusBadgeClasses(
                  project.status
                )}`}
              >
                {t(`status.${project.status}`)}
              </span>
            </div>

            {project.description && (
              <p className="text-sm text-brand-muted leading-relaxed max-w-3xl">
                {project.description}
              </p>
            )}

            <div className="flex items-center gap-4 flex-wrap text-xs text-brand-muted pt-1">
              <span className="inline-flex items-center gap-1.5">
                <span className="material-icons text-sm" aria-hidden="true">
                  event
                </span>
                <span>
                  {t('projects.deadline_label')}:{' '}
                  <strong className="text-brand-text font-medium">
                    {formatDate(project.deadline, language, true) ||
                      t('common.no_deadline')}
                  </strong>
                </span>
              </span>

              <span className="inline-flex items-center gap-1.5">
                <span className="material-icons text-sm" aria-hidden="true">
                  group
                </span>
                <span>
                  {members.length} {t('workspace.tabs.members').toLowerCase()}
                </span>
              </span>
            </div>
          </div>

          {/* LEADER-only actions */}
          {isLeader && (
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <button
                type="button"
                onClick={() => setIsInviteOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-semibold transition-colors"
              >
                <span className="material-icons text-base" aria-hidden="true">
                  person_add
                </span>
                <span>{t('workspace.members.invite_button')}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsEditOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-brand-border text-brand-text hover:bg-brand-bg text-xs font-semibold transition-colors"
              >
                <span
                  className="material-icons text-base text-brand-primary"
                  aria-hidden="true"
                >
                  edit
                </span>
                <span>{t('workspace.edit_project')}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsDeleteConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-200 text-status-danger hover:bg-red-50 text-xs font-semibold transition-colors"
              >
                <span className="material-icons text-base" aria-hidden="true">
                  delete_outline
                </span>
                <span>{t('workspace.delete_project')}</span>
              </button>
            </div>
          )}
        </div>

        {/* Live Dynamic Progress Bar */}
        <ProgressBar
          percent={project.progress_percent}
          label={t('projects.tasks_progress', {
            completed: project.completed_tasks,
            total: project.total_tasks,
          })}
        />
      </section>

      {/* Workspace Tabs */}
      <div
        role="tablist"
        aria-label={project.title}
        className="flex items-center gap-1 border-b border-brand-border overflow-x-auto"
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => handleSelectTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                isSelected
                  ? 'border-brand-primary text-brand-primary'
                  : 'border-transparent text-brand-muted hover:text-brand-text'
              }`}
            >
              <span className="material-icons text-lg" aria-hidden="true">
                {tab.icon}
              </span>
              <span>{tab.label}</span>
              <span
                className={`px-2 py-0.5 text-[11px] rounded-full ${
                  tab.highlight
                    ? 'bg-amber-100 text-status-warning font-bold'
                    : isSelected
                    ? 'bg-brand-primary/10 text-brand-primary'
                    : 'bg-slate-100 text-brand-muted'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div>
        {activeTab === 'tasks' && (
          <TasksTab
            projectId={project.id}
            projectDescription={project.description || ''}
            members={members}
            miniProjects={miniProjects}
            isLeader={isLeader}
            miniProjectFilter={miniProjectFilter}
            onMiniProjectFilterChange={handleMiniProjectFilterChange}
            onTasksChanged={handleRefreshWorkspace}
            refreshKey={tasksRefreshKey}
          />
        )}

        {activeTab === 'mini-projects' && (
          <MiniProjectsTab
            projectId={project.id}
            projectDescription={project.description || ''}
            miniProjects={miniProjects}
            isLeader={isLeader}
            onMiniProjectsChanged={handleRefreshWorkspace}
            onViewTasks={handleViewMiniProjectTasks}
          />
        )}

        {activeTab === 'validations' && isLeader && (
          <ValidationQueueTab
            submittedTasks={submittedTasks}
            loading={loadingSubmitted}
            error={submittedError}
            onRetry={loadSubmittedTasks}
            onReviewTask={handleOpenTaskDeepLink}
          />
        )}

        {activeTab === 'members' && (
          <MembersTab
            projectId={project.id}
            members={members}
            isLeader={isLeader}
            invitationsRefreshKey={invitationsRefreshKey}
            onOpenInviteModal={() => setIsInviteOpen(true)}
            onMembersChanged={loadProject}
          />
        )}
      </div>

      {/* Modals */}
      <EditProjectModal
        isOpen={isEditOpen}
        project={project}
        onClose={() => setIsEditOpen(false)}
        onUpdated={() => loadProject()}
      />

      <InviteMemberModal
        isOpen={isInviteOpen}
        projectId={project.id}
        onClose={() => setIsInviteOpen(false)}
        onCreated={() => setInvitationsRefreshKey((k) => k + 1)}
      />

      {/* Deep-Link & Validation Queue Task Detail Modal */}
      <TaskDetailModal
        taskId={deepLinkTaskId}
        projectDescription={project.description || ''}
        isOpen={Boolean(deepLinkTaskId)}
        isLeader={isLeader}
        onClose={handleCloseTaskDeepLink}
        onTaskUpdated={handleRefreshWorkspace}
      />

      {/* Delete Project Confirmation Modal */}
      {isDeleteConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          onClick={() => !deleting && setIsDeleteConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-project-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-brand-surface border border-brand-border rounded-xl shadow-xl p-6 space-y-4"
          >
            <h2
              id="delete-project-dialog-title"
              className="text-lg font-bold text-brand-text"
            >
              {t('workspace.delete_confirm_title')}
            </h2>
            <p className="text-sm text-brand-muted">
              {t('workspace.delete_confirm_message', { title: project.title })}
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setIsDeleteConfirmOpen(false)}
                disabled={deleting}
                className="px-4 py-2 rounded-lg border border-brand-border text-sm font-medium text-brand-text hover:bg-brand-bg transition-colors"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={handleDeleteProject}
                disabled={deleting}
                className="px-4 py-2 rounded-lg bg-status-danger hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {deleting
                  ? t('auth.submitting')
                  : t('workspace.delete_project')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
