import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { aiApi } from '../api/ai';
import { getApiErrorMessage } from '../api/client';
import { useLanguage } from '../context/LanguageContext';
import { useToast } from '../context/ToastContext';

export default function AiTextAssistButton({
  targetType = 'task',
  title = '',
  value = '',
  context = '',
  onChange,
  disabled = false,
}) {
  const { t } = useTranslation();
  const { language } = useLanguage();
  const { showError } = useToast();

  const containerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [previousValue, setPreviousValue] = useState(null);

  const hasText = String(value || '').trim().length > 0;
  const canTrigger = !disabled && !loading && (Boolean(String(title || '').trim()) || hasText);

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleEscape(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  async function runAction(mode) {
    setOpen(false);
    setLoading(true);
    const snapshot = value;
    try {
      const { text } = await aiApi.rewriteDescription({
        targetType,
        mode,
        title,
        description: value,
        context,
        lang: language === 'fr' ? 'fr' : 'en',
      });
      if (text) {
        setPreviousValue(snapshot);
        onChange?.(text);
      }
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div ref={containerRef} className="relative inline-flex items-center gap-2">
      {previousValue !== null && !loading && (
        <button
          type="button"
          onClick={() => {
            onChange?.(previousValue);
            setPreviousValue(null);
          }}
          className="text-xs font-medium text-brand-muted hover:text-brand-text underline transition-colors"
        >
          {t('ai.undo')}
        </button>
      )}

      <button
        type="button"
        disabled={!canTrigger}
        onClick={() => (hasText ? setOpen((v) => !v) : runAction('generate'))}
        className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border border-brand-accent/30 bg-blue-50 text-brand-accent hover:bg-blue-100/70 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        <span className="material-icons text-sm" aria-hidden="true">
          auto_awesome
        </span>
        <span>
          {loading
            ? t('ai.generating')
            : hasText
            ? t('ai.improve')
            : t('ai.generate')}
        </span>
      </button>

      {open && hasText && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-1 w-48 bg-brand-surface border border-brand-border rounded-lg shadow-lg z-30 py-1 text-xs"
        >
          {[
            ['rewrite', t('ai.actions.rewrite'), 'edit_note'],
            ['expand', t('ai.actions.expand'), 'unfold_more'],
            ['shorten', t('ai.actions.shorten'), 'compress'],
          ].map(([mode, label, icon]) => (
            <button
              key={mode}
              type="button"
              role="menuitem"
              onClick={() => runAction(mode)}
              className="w-full text-left px-3 py-2 hover:bg-brand-bg text-brand-text flex items-center gap-2 transition-colors"
            >
              <span className="material-icons text-sm text-brand-accent" aria-hidden="true">
                {icon}
              </span>
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
