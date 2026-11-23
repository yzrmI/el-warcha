export default function ProgressBar({
  percent = 0,
  label,
  showPercent = true,
  size = 'md',
}) {
  const numeric = Number(percent);
  const clamped = Number.isFinite(numeric)
    ? Math.max(0, Math.min(100, Math.round(numeric)))
    : 0;

  const heightClass = size === 'sm' ? 'h-1.5' : 'h-2.5';
  const fillClass = clamped === 100 ? 'bg-status-success' : 'bg-brand-accent';

  return (
    <div className="w-full">
      {(label || showPercent) && (
        <div className="flex items-center justify-between gap-2 mb-1.5 text-xs">
          {label ? (
            <span className="text-brand-muted truncate">{label}</span>
          ) : (
            <span />
          )}
          {showPercent && (
            <span
              className={`font-semibold shrink-0 ${
                clamped === 100 ? 'text-status-success' : 'text-brand-primary'
              }`}
            >
              {clamped}%
            </span>
          )}
        </div>
      )}

      <div
        role="progressbar"
        aria-valuenow={clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label || `${clamped}%`}
        className={`w-full ${heightClass} rounded-full bg-slate-200 overflow-hidden`}
      >
        <div
          className={`${heightClass} ${fillClass} rounded-full transition-all duration-300`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}
