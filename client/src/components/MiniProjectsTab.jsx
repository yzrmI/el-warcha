import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import ProgressBar from './ProgressBar';
import MiniProjectModal from './MiniProjectModal';
import { formatDate } from '../utils/formatters';

export default function MiniProjectsTab({
  projectId,
  projectDescription = '',
  miniProjects,
  isLeader,
  onMiniProjectsChanged,
  onViewTasks,
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { showSuccess, showError } = useToast();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMiniProject, setEditingMiniProject] = useState(null);
  const [miniProjectToDelete, setMiniProjectToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  function handleOpenCreate() {
    setEditingMiniProject(null);
    setIsModalOpen(true);
  }

  function handleOpenEdit(mp) {
    setEditingMiniProject(mp);
    setIsModalOpen(true);
  }

  async function handleConfirmDelete() {
    if (!miniProjectToDelete) return;
    setDeleting(true);
    try {
      await apiClient.delete(`/mini-projects/${miniProjectToDelete.id}`);
      showSuccess(t('workspace.mini_projects.delete_success'));
      setMiniProjectToDelete(null);
      await onMiniProjectsChanged?.();
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-brand-text">
            {t('workspace.mini_projects.title')} ({miniProjects.length})
          </h2>
          <p className="text-xs text-brand-muted mt-0.5">
            {t('workspace.mini_projects.subtitle')}
          </p>
        </div>

        {isLeader && (
          <button
            type="button"
            onClick={handleOpenCreate}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-semibold shadow-sm transition-colors self-start sm:self-auto"
          >
            <span className="material-icons text-base" aria-hidden="true">
              add
            </span>
            <span>{t('workspace.mini_projects.new_button')}</span>
          </button>
        )}
      </div>

      {/* Empty State or Cards Grid */}
      {miniProjects.length === 0 ? (
        <div className="bg-brand-surface border border-brand-border rounded-xl p-10 text-center">
          <div className="w-14 h-14 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto mb-3">
            <span className="material-icons text-3xl" aria-hidden="true">
              account_tree
            </span>
          </div>
          <h3 className="text-base font-bold text-brand-text">
            {t('workspace.mini_projects.empty_title')}
          </h3>
          <p className="text-sm text-brand-muted mt-1 max-w-md mx-auto">
            {isLeader
              ? t('workspace.mini_projects.empty_description_leader')
              : t('workspace.mini_projects.empty_description_member')}
          </p>
          {isLeader && (
            <button
              type="button"
              onClick={handleOpenCreate}
              className="mt-5 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold transition-colors"
            >
              <span className="material-icons text-lg" aria-hidden="true">
                add
              </span>
              <span>{t('workspace.mini_projects.new_button')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {miniProjects.map((mp) => (
            <article
              key={mp.id}
              className="bg-brand-surface border border-brand-border rounded-xl p-5 shadow-sm hover:border-brand-accent/70 transition-colors flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-bold text-brand-text break-words">
                    {mp.title}
                  </h3>

                  {isLeader && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(mp)}
                        aria-label={`${t('common.edit')} ${mp.title}`}
                        title={t('common.edit')}
                        className="p-1.5 rounded-lg text-brand-muted hover:text-brand-primary hover:bg-brand-bg transition-colors"
                      >
                        <span className="material-icons text-lg" aria-hidden="true">
                          edit
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setMiniProjectToDelete(mp)}
                        aria-label={`${t('common.delete')} ${mp.title}`}
                        title={t('common.delete')}
                        className="p-1.5 rounded-lg text-brand-muted hover:text-status-danger hover:bg-red-50 transition-colors"
                      >
                        <span className="material-icons text-lg" aria-hidden="true">
                          delete_outline
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {mp.description && (
                  <p className="text-sm text-brand-muted line-clamp-3">
                    {mp.description}
                  </p>
                )}
              </div>

              <div className="space-y-3">
                <ProgressBar
                  percent={mp.progress_percent}
                  label={t('projects.tasks_progress', {
                    completed: mp.completed_tasks,
                    total: mp.total_tasks,
                  })}
                  size="sm"
                />

                <div className="pt-3 border-t border-brand-border flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 text-brand-muted truncate">
                    <span className="material-icons text-sm" aria-hidden="true">
                      event
                    </span>
                    <span className="truncate">
                      {formatDate(mp.deadline, language, true) ||
                        t('common.no_deadline')}
                    </span>
                  </span>

                  <button
                    type="button"
                    onClick={() => onViewTasks?.(mp.id)}
                    className="inline-flex items-center gap-1 font-semibold text-brand-accent hover:text-brand-primary shrink-0 transition-colors"
                  >
                    <span>{t('workspace.mini_projects.view_tasks')}</span>
                    <span className="material-icons text-sm" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <MiniProjectModal
        isOpen={isModalOpen}
        projectId={projectId}
        projectDescription={projectDescription}
        miniProject={editingMiniProject}
        onClose={() => setIsModalOpen(false)}
        onSaved={() => onMiniProjectsChanged?.()}
      />

      {/* Delete Confirmation Modal */}
      {miniProjectToDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          onClick={() => !deleting && setMiniProjectToDelete(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-mp-dialog-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-brand-surface border border-brand-border rounded-xl shadow-xl p-6 space-y-4"
          >
            <h3
              id="delete-mp-dialog-title"
              className="text-lg font-bold text-brand-text"
            >
              {t('workspace.mini_projects.delete_confirm_title')}
            </h3>
            <p className="text-sm text-brand-muted">
              {t('workspace.mini_projects.delete_confirm_message', {
                title: miniProjectToDelete.title,
                count: miniProjectToDelete.total_tasks ?? 0,
              })}
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setMiniProjectToDelete(null)}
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
