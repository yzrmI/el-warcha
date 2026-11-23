import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import ProgressBar from '../components/ProgressBar';
import CreateProjectModal from '../components/CreateProjectModal';
import {
  formatDate,
  getRoleBadgeClasses,
  getStatusBadgeClasses,
} from '../utils/formatters';

const STATUS_OPTIONS = ['', 'ACTIVE', 'COMPLETED', 'ARCHIVED'];

export default function ProjectsPage() {
  const { t } = useTranslation();
  const { language } = useLanguage();

  const [projects, setProjects] = useState([]);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // Debounce keyword search by 300ms to avoid firing a request on every keystroke
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (debouncedSearch) params.search = debouncedSearch;
      if (statusFilter) params.status = statusFilter;

      const { data } = await apiClient.get('/projects', { params });
      setProjects(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(getApiErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, t]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  function handleProjectCreated(newProject) {
    // If filters allow it, prepend immediately; otherwise reload to keep filters accurate
    if (!debouncedSearch && (!statusFilter || statusFilter === newProject.status)) {
      setProjects((prev) => [newProject, ...prev]);
    } else {
      loadProjects();
    }
  }

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-brand-text">
            {t('projects.title')}
          </h1>
          <p className="text-sm text-brand-muted mt-1">
            {t('projects.subtitle')}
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

      {/* Search & Status Filter Bar */}
      <div className="bg-brand-surface border border-brand-border rounded-xl p-4 shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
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
            placeholder={t('projects.search_placeholder')}
            aria-label={t('common.search')}
            className="w-full pl-10 pr-3.5 py-2 rounded-lg border border-brand-border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
          />
        </div>

        <div className="sm:w-52">
          <label htmlFor="project-status-filter" className="sr-only">
            {t('projects.status_filter')}
          </label>
          <select
            id="project-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg border border-brand-border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt || 'ALL'} value={opt}>
                {opt ? t(`status.${opt}`) : t('common.all')}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Content states: Loading / Error / Empty / Grid */}
      {loading ? (
        <div
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
          role="status"
          aria-live="polite"
        >
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-48 bg-brand-surface border border-brand-border rounded-xl animate-pulse"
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
            onClick={loadProjects}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary text-white text-sm font-semibold hover:bg-brand-primary-hover transition-colors"
          >
            <span className="material-icons text-base" aria-hidden="true">
              refresh
            </span>
            <span>{t('common.retry')}</span>
          </button>
        </div>
      ) : projects.length === 0 ? (
        <div className="bg-brand-surface border border-brand-border rounded-xl p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto mb-3">
            <span className="material-icons text-3xl" aria-hidden="true">
              folder_open
            </span>
          </div>
          <h2 className="text-base font-bold text-brand-text">
            {t('projects.empty_title')}
          </h2>
          <p className="text-sm text-brand-muted mt-1 max-w-md mx-auto">
            {t('projects.empty_description')}
          </p>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="mt-5 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold transition-colors"
          >
            <span className="material-icons text-lg" aria-hidden="true">
              add
            </span>
            <span>{t('projects.new_project')}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projects.map((project) => (
            <Link
              key={project.id}
              to={`/projects/${project.id}`}
              className="group bg-brand-surface border border-brand-border rounded-xl p-5 shadow-sm hover:border-brand-accent hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-2">
                  <h2 className="text-base font-bold text-brand-text group-hover:text-brand-primary transition-colors line-clamp-1">
                    {project.title}
                  </h2>
                  <span
                    className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border shrink-0 ${getRoleBadgeClasses(
                      project.role
                    )}`}
                  >
                    {t(`roles.${project.role}`)}
                  </span>
                </div>

                <div className="mb-3">
                  <span
                    className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded-full border ${getStatusBadgeClasses(
                      project.status
                    )}`}
                  >
                    {t(`status.${project.status}`)}
                  </span>
                </div>

                {project.description && (
                  <p className="text-sm text-brand-muted line-clamp-2 mb-4">
                    {project.description}
                  </p>
                )}
              </div>

              <div className="space-y-3 pt-2">
                <ProgressBar
                  percent={project.progress_percent}
                  label={t('projects.tasks_progress', {
                    completed: project.completed_tasks,
                    total: project.total_tasks,
                  })}
                />

                <div className="pt-3 border-t border-brand-border flex items-center justify-between text-xs text-brand-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="material-icons text-sm" aria-hidden="true">
                      event
                    </span>
                    <span>
                      {formatDate(project.deadline, language) ||
                        t('common.no_deadline')}
                    </span>
                  </span>

                  <span className="inline-flex items-center gap-1 font-semibold text-brand-accent group-hover:text-brand-primary">
                    <span>{t('common.view')}</span>
                    <span className="material-icons text-sm" aria-hidden="true">
                      arrow_forward
                    </span>
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      <CreateProjectModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={handleProjectCreated}
      />
    </div>
  );
}
