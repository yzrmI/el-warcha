import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { QRCodeCanvas } from 'qrcode.react';

/**
 * Resolve the canonical browser-accessible invite URL for sharing or encoding in a QR code.
 */
export function resolveInviteUrl(invite) {
  if (!invite) return '';
  if (invite.token) {
    return `${window.location.origin}/invite/${invite.token}`;
  }
  return invite.invite_url || '';
}

/**
 * Readonly invite URL input paired with a copy button.
 */
export function CopyInviteLinkRow({ url, onCopyUrl }) {
  const { t } = useTranslation();

  return (
    <div className="flex items-center gap-2">
      <input
        type="text"
        readOnly
        value={url}
        onFocus={(e) => e.target.select()}
        aria-label={t('workspace.invite_modal.share_link_ready')}
        className="flex-1 px-3 py-2 rounded-lg border border-brand-border bg-brand-bg text-xs font-mono text-brand-text"
      />
      <button
        type="button"
        onClick={() => onCopyUrl(url)}
        className="px-3.5 py-2 rounded-lg bg-brand-primary hover:bg-brand-primary-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
      >
        <span className="material-icons text-base" aria-hidden="true">
          content_copy
        </span>
        <span>{t('workspace.members.copy_link')}</span>
      </button>
    </div>
  );
}

/**
 * Renders a scannable QR code card for an invite URL with a PNG download action.
 */
export function InviteQrCodePanel({ url, size = 176 }) {
  const { t } = useTranslation();
  const containerRef = useRef(null);

  if (!url) return null;

  function handleDownloadPng() {
    const canvas = containerRef.current?.querySelector('canvas');
    if (!canvas) return;
    const pngUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = 'el-warcha-invite-qr.png';
    link.click();
  }

  return (
    <div className="flex flex-col items-center gap-3 p-4 rounded-xl bg-brand-bg border border-brand-border">
      <div
        ref={containerRef}
        className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-sm inline-flex"
      >
        <QRCodeCanvas
          value={url}
          size={size}
          bgColor="#ffffff"
          fgColor="#0f172a"
          level="M"
          includeMargin
        />
      </div>

      <p className="text-xs text-brand-muted text-center">
        {t('workspace.invite_modal.qr_scan_hint')}
      </p>

      <button
        type="button"
        onClick={handleDownloadPng}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-brand-border bg-brand-surface hover:bg-slate-50 text-xs font-semibold text-brand-text transition-colors"
      >
        <span className="material-icons text-sm text-brand-primary" aria-hidden="true">
          download
        </span>
        <span>{t('workspace.invite_modal.download_qr')}</span>
      </button>
    </div>
  );
}

/**
 * Modal displaying an existing invitation's QR code along with its copyable link.
 */
export function InviteQrCodeModal({ invite, onClose, onCopyUrl }) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!invite) return;
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [invite, onClose]);

  if (!invite) return null;

  const url = resolveInviteUrl(invite);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-qr-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-brand-surface border border-brand-border rounded-xl shadow-xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-brand-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-icons text-xl text-brand-primary" aria-hidden="true">
              qr_code_2
            </span>
            <h3 id="invite-qr-modal-title" className="text-base font-bold text-brand-text">
              {t('workspace.members.qr_modal_title')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="p-1.5 rounded-lg text-brand-muted hover:text-brand-text hover:bg-brand-bg transition-colors"
          >
            <span className="material-icons text-xl" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-xs font-medium text-brand-muted text-center truncate">
            {invite.email || t('workspace.members.open_link_label')}
          </p>

          <InviteQrCodePanel url={url} size={200} />

          <CopyInviteLinkRow url={url} onCopyUrl={onCopyUrl} />
        </div>
      </div>
    </div>
  );
}
