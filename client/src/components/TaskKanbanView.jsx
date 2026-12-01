import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  formatDate,
  getPriorityBadgeClasses,
} from '../utils/formatters';

const COLUMNS = [
  { key: 'TODO', accent: 'border-t-slate-400' },
  { key: 'IN_PROGRESS', accent: 'border-t-brand-accent' },
  { key: 'SUBMITTED', accent: 'border-t-status-warning' },
  { key: 'COMPLETED', accent: 'border-t-status-success' },
];

function isTaskOverdue(task) {
  if (!task?.deadline || task.status === 'COMPLETED') return false;
  const normalized =
    typeof task.deadline === 'string' && !task.deadline.includes('T')
      ? `${task.deadline.replace(' ', 'T')}Z`
      : task.deadline;
  const date = new Date(normalized);
  return !Number.isNaN(date.getTime()) && date.getTime() < Date.now();
}

export default function TaskKanbanView({
  tasks,
  currentUserId,
  language,
  onStatusChange,
  onSelectTask,
}) {
  const { t } = useTranslation();
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [overColumn, setOverColumn] = useState(null);

  const draggedTask = tasks.find((item) => item.id === draggedTaskId) || null;

  function canDragTask(task) {
    return (
      Number(task.assignee_id) === Number(currentUserId) &&
      (task.status === 'TODO' || task.status === 'IN_PROGRESS')
    );
  }

  function isDropAllowed(targetStatus) {
    if (!draggedTask || draggedTask.status === targetStatus) return false;
    return targetStatus === 'TODO' || targetStatus === 'IN_PROGRESS' || targetStatus === 'SUBMITTED';
  }

  async function handleDrop(targetStatus) {
    setOverColumn(null);
    if (!draggedTask) return;
    const task = draggedTask;
    setDraggedTaskId(null);

    if (!isDropAllowed(targetStatus)) return;
    if (targetStatus === 'SUBMITTED') {
      // Opening TaskDetailModal lets the assignee attach comment/link/file via SubmissionForm
      onSelectTask?.(task.id);
      return;
    }

    await onStatusChange?.(task, targetStatus);
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
      {COLUMNS.map((col) => {
        const colTasks = tasks.filter((task) => task.status === col.key);
        const isOver = overColumn === col.key && isDropAllowed(col.key);

        return (
          <section
            key={col.key}
            onDragOver={(e) => {
              if (!isDropAllowed(col.key)) return;
              e.preventDefault();
              setOverColumn(col.key);
            }}
            onDragLeave={() => setOverColumn(null)}
            onDrop={() => handleDrop(col.key)}
            className={`rounded-xl bg-brand-bg/70 border border-brand-border border-t-4 ${col.accent} p-3 min-h-[340px] flex flex-col transition-all ${
              isOver ? 'ring-2 ring-brand-accent bg-blue-50/40' : ''
            }`}
          >
            <div className="flex items-center justify-between mb-3 px-1">
              <h3 className="font-bold text-xs uppercase tracking-wide text-brand-text">
                {t(`status.${col.key}`)}
              </h3>
              <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-brand-surface border border-brand-border text-brand-muted">
                {colTasks.length}
              </span>
            </div>

            <div className="space-y-2.5 flex-1">
              {colTasks.map((task) => {
                const draggable = canDragTask(task);
                const overdue = isTaskOverdue(task);

                return (
                  <article
                    key={task.id}
                    draggable={draggable}
                    onDragStart={() => setDraggedTaskId(task.id)}
                    onDragEnd={() => {
                      setDraggedTaskId(null);
                      setOverColumn(null);
                    }}
                    onClick={() => onSelectTask?.(task.id)}
                    className={`bg-brand-surface p-3.5 rounded-xl border border-brand-border shadow-sm hover:border-brand-accent/70 cursor-pointer transition-colors space-y-2 ${
                      draggable ? 'active:opacity-70' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-brand-text line-clamp-2 break-words">
                        {task.title}
                      </p>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-full border shrink-0 ${getPriorityBadgeClasses(
                          task.priority
                        )}`}
                      >
                        {t(`priority.${task.priority}`)}
                      </span>
                    </div>

                    {task.mini_project_title && (
                      <p className="text-[11px] text-brand-accent font-medium truncate">
                        {task.mini_project_title}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 text-[11px] text-brand-muted pt-1">
                      <span className="truncate">{task.assignee_name}</span>
                      <span
                        className={`shrink-0 font-medium ${
                          overdue ? 'text-status-danger' : ''
                        }`}
                      >
                        {formatDate(task.deadline, language, false)}
                      </span>
                    </div>
                  </article>
                );
              })}

              {colTasks.length === 0 && (
                <div className="h-24 rounded-lg border border-dashed border-brand-border/80 flex items-center justify-center text-xs text-brand-muted">
                  {t('workspace.tasks.kanban_empty')}
                </div>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
