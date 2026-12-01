import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { aiApi } from '../api/ai';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';
import { datetimeLocalToIso, isoToDatetimeLocal } from '../utils/formatters';

const PRIORITY_OPTIONS = ['LOW', 'MEDIUM', 'HIGH'];

function defaultDeadlineFromDays(days) {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(1, Number(days) || 2));
  d.setHours(18, 0, 0, 0);
  return isoToDatetimeLocal(d.toISOString());
}

export default function AiTaskSuggestionsModal({
  isOpen,
  projectId,
  members = [],
  miniProjects = [],
  defaultMiniProjectId = '',
  onClose,
  onTasksCreated,
}) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { language } = useLanguage();
  const { showSuccess, showError } = useToast();

  const [focus, setFocus] = useState('');
  const [count, setCount] = useState(5);
  const [suggestions, setSuggestions] = useState([]);
  const [selected, setSelected] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const defaultAssigneeId = String(
    members.find((m) => Number(m.user_id) === Number(user?.id))?.user_id ||
      members[0]?.user_id ||
      ''
  );

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    function handleKeyDown(e) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  async function handleGenerate(e) {
    e?.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { tasks } = await aiApi.suggestTasks(projectId, {
        count,
        focus,
        lang: language === 'fr' ? 'fr' : 'en',
      });

      const hydrated = (tasks || []).map((item) => ({
        title: item.title || '',
        description: item.description || '',
        priority: PRIORITY_OPTIONS.includes(item.priority) ? item.priority : 'MEDIUM',
        assignee_id: defaultAssigneeId,
        mini_project_id: defaultMiniProjectId ? String(defaultMiniProjectId) : '',
        deadline: defaultDeadlineFromDays(item.estimated_days),
      }));

      setSuggestions(hydrated);
      const nextSelected = {};
      hydrated.forEach((_, idx) => {
        nextSelected[idx] = true;
      });
      setSelected(nextSelected);
    } catch (err) {
      setError(getApiErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }

  function updateSuggestion(idx, patch) {
    setSuggestions((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  }

  async function handleSaveSelected() {
    const chosen = suggestions.filter((_, idx) => selected[idx]);
    if (chosen.length === 0) return;

    for (const item of chosen) {
      if (!item.title.trim()) {
        setError(t('workspace.tasks.validation_title_required'));
        return;
      }
      if (!item.assignee_id) {
        setError(t('workspace.tasks.validation_assignee_required'));
        return;
      }
      if (!item.deadline || !datetimeLocalToIso(item.deadline)) {
        setError(t('workspace.tasks.validation_deadline_required'));
        return;
      }
    }

    setSaving(true);
    setError('');
    try {
      await Promise.all(
        chosen.map((task) =>
          apiClient.post(`/projects/${projectId}/tasks`, {
            mini_project_id: task.mini_project_id ? Number(task.mini_project_id) : null,
            title: task.title.trim(),
            description: task.description.trim() ? task.description.trim() : null,
            assignee_id: Number(task.assignee_id),
            priority: task.priority,
            deadline: datetimeLocalToIso(task.deadline),
          })
        )
      );
      showSuccess(t('ai.bulk_create_success', { count: chosen.length }));
      await onTasksCreated?.();
      onClose();
    } catch (err) {
      const msg = getApiErrorMessage(err, t);
      setError(msg);
      showError(msg);
    } finally {
      setSaving(false);
    }
  }

  const selectedCount = Object.values(selected).filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      onClick={() => !saving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="ai-suggest-tasks-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-brand-surface border border-brand-border rounded-xl shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-brand-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-icons text-brand-accent" aria-hidden="true">
              auto_awesome
            </span>
            <h2 id="ai-suggest-tasks-title" className="text-lg font-bold text-brand-text">
              {t('ai.suggest_tasks_title')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-brand-muted hover:text-brand-text hover:bg-brand-bg transition-colors"
          >
            <span className="material-icons text-xl" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        {/* Prompt Bar */}
        <form
          onSubmit={handleGenerate}
          className="px-6 py-4 border-b border-brand-border bg-brand-bg/50 flex flex-wrap items-center gap-3"
        >
          <input
            type="text"
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            placeholder={t('ai.focus_placeholder')}
            className="flex-1 min-w-[200px] px-3.5 py-2 rounded-lg border border-brand-border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
          />
          <select
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            aria-label={t('ai.task_count_label')}
            className="px-3 py-2 rounded-lg border border-brand-border text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent focus:border-brand-accent"
          >
            {[3, 5, 8].map((n) => (
              <option key={n} value={n}>
                {t('ai.count_option', { count: n })}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={loading || saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-sm font-semibold disabled:opacity-60 transition-colors"
          >
            <span className="material-icons text-base" aria-hidden="true">
              auto_awesome
            </span>
            <span>{loading ? t('ai.generating') : t('ai.generate_suggestions')}</span>
          </button>
        </form>

        {/* Results */}
        <div className="p-6 overflow-y-auto space-y-3 flex-1">
          {error && (
            <p
              className="text-xs sm:text-sm text-status-danger bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5"
              role="alert"
            >
              {error}
            </p>
          )}

          {!loading && suggestions.length === 0 && (
            <div className="text-center py-10 space-y-2">
              <span
                className="material-icons text-4xl text-brand-accent/70"
                aria-hidden="true"
              >
                psychology
              </span>
              <p className="text-sm text-brand-muted max-w-md mx-auto">
                {t('ai.empty_prompt')}
              </p>
            </div>
          )}

          {loading && (
            <div className="space-y-3 animate-pulse" role="status" aria-live="polite">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-28 rounded-xl border border-brand-border bg-brand-bg/70"
                />
              ))}
            </div>
          )}

          {!loading &&
            suggestions.map((task, idx) => (
              <div
                key={idx}
                className={`border rounded-xl p-4 space-y-3 transition-colors ${
                  selected[idx]
                    ? 'border-brand-accent/60 bg-blue-50/20'
                    : 'border-brand-border opacity-60'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={Boolean(selected[idx])}
                    onChange={(e) =>
                      setSelected((prev) => ({ ...prev, [idx]: e.target.checked }))
                    }
                    aria-label={task.title}
                    className="mt-1.5 h-4 w-4 rounded border-brand-border text-brand-primary focus:ring-brand-accent"
                  />

                  <div className="flex-1 space-y-2.5 min-w-0">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        maxLength={180}
                        value={task.title}
                        onChange={(e) => updateSuggestion(idx, { title: e.target.value })}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-brand-border text-sm font-semibold bg-white text-brand-text focus:ring-2 focus:ring-brand-accent"
                      />
                      <select
                        value={task.priority}
                        onChange={(e) => updateSuggestion(idx, { priority: e.target.value })}
                        className="px-2.5 py-1.5 rounded-lg border border-brand-border text-xs font-medium bg-white text-brand-text focus:ring-2 focus:ring-brand-accent"
                      >
                        {PRIORITY_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {t(`priority.${opt}`)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <textarea
                      rows={2}
                      value={task.description}
                      onChange={(e) =>
                        updateSuggestion(idx, { description: e.target.value })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-brand-border text-xs sm:text-sm bg-white text-brand-text focus:ring-2 focus:ring-brand-accent resize-y"
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-brand-muted mb-1">
                          {t('workspace.tasks.field_assignee')} *
                        </label>
                        <select
                          value={task.assignee_id}
                          onChange={(e) =>
                            updateSuggestion(idx, { assignee_id: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-brand-border text-xs bg-white text-brand-text"
                        >
                          <option value="">{t('workspace.tasks.select_assignee')}</option>
                          {members.map((member) => (
                            <option key={member.user_id} value={String(member.user_id)}>
                              {member.full_name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-brand-muted mb-1">
                          {t('workspace.tasks.field_mini_project')}
                        </label>
                        <select
                          value={task.mini_project_id}
                          onChange={(e) =>
                            updateSuggestion(idx, { mini_project_id: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-brand-border text-xs bg-white text-brand-text"
                        >
                          <option value="">{t('workspace.tasks.no_mini_project')}</option>
                          {miniProjects.map((mp) => (
                            <option key={mp.id} value={String(mp.id)}>
                              {mp.title}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-brand-muted mb-1">
                          {t('workspace.tasks.field_deadline')} *
                        </label>
                        <input
                          type="datetime-local"
                          value={task.deadline}
                          onChange={(e) =>
                            updateSuggestion(idx, { deadline: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-brand-border text-xs bg-white text-brand-text"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-brand-border flex items-center justify-end gap-3 bg-brand-surface">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-lg border border-brand-border text-sm font-medium text-brand-text hover:bg-brand-bg transition-colors"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            disabled={saving || selectedCount === 0}
            onClick={handleSaveSelected}
            className="px-4 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <span className="material-icons text-base" aria-hidden="true">
              add_task
            </span>
            <span>
              {saving
                ? t('ai.saving')
                : t('ai.add_selected', { count: selectedCount })}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
