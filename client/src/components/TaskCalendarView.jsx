import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getStatusBadgeClasses } from '../utils/formatters';

function parseDeadlineDate(value) {
  if (!value) return null;
  const normalized =
    typeof value === 'string' && !value.includes('T')
      ? `${value.replace(' ', 'T')}Z`
      : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function toDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function TaskCalendarView({ tasks, language, onSelectTask }) {
  const { t } = useTranslation();
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const tasksByDate = useMemo(() => {
    const map = {};
    for (const task of tasks) {
      const date = parseDeadlineDate(task.deadline);
      if (!date) continue;
      const key = toDateKey(date);
      if (!map[key]) map[key] = [];
      map[key].push(task);
    }
    return map;
  }, [tasks]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7; // Monday start
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = toDateKey(new Date());

  const cells = [
    ...Array(firstDayOffset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => new Date(year, month, i + 1)),
  ];

  const locale = language === 'en' ? 'en-US' : 'fr-FR';
  const monthLabel = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
  }).format(cursor);

  const weekdayKeys = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

  return (
    <div className="bg-brand-surface border border-brand-border rounded-xl shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-brand-border bg-brand-bg/40">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            aria-label={t('calendar.prev_month')}
            className="p-1.5 rounded-lg border border-brand-border bg-white text-brand-text hover:bg-brand-bg transition-colors"
          >
            <span className="material-icons text-base" aria-hidden="true">
              chevron_left
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
            }}
            className="px-2.5 py-1 rounded-lg border border-brand-border bg-white text-xs font-semibold text-brand-text hover:bg-brand-bg transition-colors"
          >
            {t('calendar.today')}
          </button>
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            aria-label={t('calendar.next_month')}
            className="p-1.5 rounded-lg border border-brand-border bg-white text-brand-text hover:bg-brand-bg transition-colors"
          >
            <span className="material-icons text-base" aria-hidden="true">
              chevron_right
            </span>
          </button>
        </div>

        <h3 className="text-sm sm:text-base font-bold text-brand-text capitalize">
          {monthLabel}
        </h3>
      </div>

      {/* Weekdays */}
      <div className="grid grid-cols-7 bg-brand-bg/60 border-b border-brand-border text-[11px] font-bold uppercase tracking-wide text-brand-muted">
        {weekdayKeys.map((day) => (
          <div key={day} className="p-2 text-center">
            {t(`calendar.days.${day}`)}
          </div>
        ))}
      </div>

      {/* Days grid */}
      <div className="grid grid-cols-7 auto-rows-[minmax(96px,auto)]">
        {cells.map((date, idx) => {
          if (!date) {
            return (
              <div
                key={`empty-${idx}`}
                className="border-b border-r border-brand-border/70 bg-brand-bg/30"
              />
            );
          }

          const key = toDateKey(date);
          const dayTasks = tasksByDate[key] || [];
          const isToday = key === todayKey;

          return (
            <div
              key={key}
              className={`border-b border-r border-brand-border/70 p-1.5 space-y-1 min-w-0 ${
                isToday ? 'bg-blue-50/40' : ''
              }`}
            >
              <div
                className={`text-xs font-semibold px-1 ${
                  isToday ? 'text-brand-primary font-bold' : 'text-brand-muted'
                }`}
              >
                {date.getDate()}
              </div>

              {dayTasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onSelectTask?.(task.id)}
                  title={`${task.title} (${t(`status.${task.status}`)})`}
                  className={`w-full text-left text-[11px] font-medium px-1.5 py-0.5 rounded border truncate block transition-opacity hover:opacity-85 ${getStatusBadgeClasses(
                    task.status
                  )}`}
                >
                  {task.title}
                </button>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
