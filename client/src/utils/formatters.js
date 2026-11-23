/**
 * Formats a MySQL/ISO date-time value using the active UI language ('fr' or 'en').
 */
export function formatDate(value, language = 'fr', includeTime = false) {
  if (!value) return null;

  const normalized =
    typeof value === 'string' && !value.includes('T')
      ? `${value.replace(' ', 'T')}Z`
      : value;

  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) return null;

  const locale = language === 'en' ? 'en-US' : 'fr-FR';
  const options = includeTime
    ? {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }
    : {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      };

  return new Intl.DateTimeFormat(locale, options).format(date);
}

/**
 * Converts an HTML <input type="datetime-local"> string into an ISO-8601 UTC string
 * accepted by the backend API.
 */
export function datetimeLocalToIso(localValue) {
  if (!localValue || !localValue.trim()) return null;
  const date = new Date(localValue);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

export function getRoleBadgeClasses(role) {
  if (role === 'LEADER') {
    return 'bg-brand-primary/10 text-brand-primary border-brand-primary/20';
  }
  return 'bg-slate-100 text-brand-muted border-brand-border';
}

export function getStatusBadgeClasses(status) {
  switch (status) {
    case 'COMPLETED':
    case 'ACCEPTED':
      return 'bg-green-50 text-status-success border-green-200';
    case 'IN_PROGRESS':
    case 'ACTIVE':
      return 'bg-blue-50 text-brand-primary border-blue-200';
    case 'SUBMITTED':
    case 'PENDING':
      return 'bg-amber-50 text-status-warning border-amber-200';
    case 'REJECTED':
      return 'bg-red-50 text-status-danger border-red-200';
    case 'ARCHIVED':
    case 'TODO':
    default:
      return 'bg-slate-100 text-brand-muted border-brand-border';
  }
}

export function getPriorityBadgeClasses(priority) {
  switch (priority) {
    case 'HIGH':
      return 'bg-red-50 text-status-danger border-red-200';
    case 'MEDIUM':
      return 'bg-amber-50 text-status-warning border-amber-200';
    case 'LOW':
    default:
      return 'bg-slate-100 text-brand-muted border-brand-border';
  }
}
