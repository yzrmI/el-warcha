import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient, { getApiErrorMessage } from '../api/client';
import { useToast } from '../context/ToastContext';
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  FILE_INPUT_ACCEPT,
  MAX_UPLOAD_SIZE_MB,
  formatFileSize,
  validateSelectedFile,
} from '../utils/fileDownload';

export default function SubmissionForm({ taskId, onSubmitted }) {
  const { t } = useTranslation();
  const { showSuccess, showError } = useToast();
  const fileInputRef = useRef(null);

  const [comment, setComment] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  function handleFileChange(e) {
    const file = e.target.files?.[0] || null;
    setFieldErrors((prev) => ({ ...prev, file: undefined, general: undefined }));

    if (!file) {
      setSelectedFile(null);
      return;
    }

    const check = validateSelectedFile(file);
    if (!check.valid) {
      if (check.reason === 'type') {
        setFieldErrors((prev) => ({
          ...prev,
          file: t('submissions.validation_file_type', {
            extensions: ALLOWED_UPLOAD_EXTENSIONS.join(', '),
          }),
        }));
      } else if (check.reason === 'size') {
        setFieldErrors((prev) => ({
          ...prev,
          file: t('submissions.validation_file_size', {
            max: MAX_UPLOAD_SIZE_MB,
          }),
        }));
      }
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setSelectedFile(file);
  }

  function handleClearFile() {
    setSelectedFile(null);
    setFieldErrors((prev) => ({ ...prev, file: undefined }));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  function validate() {
    const errors = {};
    const trimmedComment = comment.trim();
    const trimmedLink = linkUrl.trim();

    if (!trimmedComment && !trimmedLink && !selectedFile) {
      errors.general = t('submissions.validation_empty');
    }

    if (trimmedLink) {
      try {
        const parsed = new URL(trimmedLink);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          errors.link_url = t('submissions.validation_url');
        }
      } catch {
        errors.link_url = t('submissions.validation_url');
      }
    }

    return errors;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    try {
      const formData = new FormData();
      if (comment.trim()) {
        formData.append('comment', comment.trim());
      }
      if (linkUrl.trim()) {
        formData.append('link_url', linkUrl.trim());
      }
      if (selectedFile) {
        formData.append('file', selectedFile);
      }

      const { data } = await apiClient.post(
        `/tasks/${taskId}/submissions`,
        formData
      );

      setComment('');
      setLinkUrl('');
      handleClearFile();
      showSuccess(t('submissions.submit_success'));
      await onSubmitted?.(data);
    } catch (err) {
      showError(getApiErrorMessage(err, t));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="bg-brand-bg/70 border border-brand-border rounded-xl p-4 sm:p-5 space-y-4"
    >
      <div>
        <h3 className="text-sm font-bold text-brand-text flex items-center gap-2">
          <span className="material-icons text-lg text-brand-primary" aria-hidden="true">
            upload_file
          </span>
          <span>{t('submissions.form_title')}</span>
        </h3>
        <p className="text-xs text-brand-muted mt-0.5">
          {t('submissions.form_subtitle')}
        </p>
      </div>

      {fieldErrors.general && (
        <div
          role="alert"
          className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-status-danger flex items-center gap-2"
        >
          <span className="material-icons text-base shrink-0" aria-hidden="true">
            error_outline
          </span>
          <span>{fieldErrors.general}</span>
        </div>
      )}

      {/* Comment */}
      <div>
        <label
          htmlFor={`submission-comment-${taskId}`}
          className="block text-xs font-semibold text-brand-text mb-1"
        >
          {t('submissions.comment_label')}
        </label>
        <textarea
          id={`submission-comment-${taskId}`}
          rows={3}
          value={comment}
          onChange={(e) => {
            setComment(e.target.value);
            if (fieldErrors.general) {
              setFieldErrors((prev) => ({ ...prev, general: undefined }));
            }
          }}
          placeholder={t('submissions.comment_placeholder')}
          className="w-full px-3.5 py-2 rounded-lg border border-brand-border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent resize-y"
        />
      </div>

      {/* Deliverable Link URL */}
      <div>
        <label
          htmlFor={`submission-link-${taskId}`}
          className="block text-xs font-semibold text-brand-text mb-1"
        >
          {t('submissions.link_label')}
        </label>
        <div className="relative">
          <span
            className="material-icons text-base text-brand-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          >
            link
          </span>
          <input
            id={`submission-link-${taskId}`}
            type="url"
            value={linkUrl}
            onChange={(e) => {
              setLinkUrl(e.target.value);
              if (fieldErrors.link_url || fieldErrors.general) {
                setFieldErrors((prev) => ({
                  ...prev,
                  link_url: undefined,
                  general: undefined,
                }));
              }
            }}
            placeholder={t('submissions.link_placeholder')}
            aria-invalid={Boolean(fieldErrors.link_url)}
            className={`w-full pl-9 pr-3.5 py-2 rounded-lg border text-sm bg-white text-brand-text placeholder:text-brand-muted focus:ring-2 focus:ring-brand-accent focus:border-brand-accent ${
              fieldErrors.link_url ? 'border-status-danger' : 'border-brand-border'
            }`}
          />
        </div>
        {fieldErrors.link_url && (
          <p className="mt-1 text-xs text-status-danger" role="alert">
            {fieldErrors.link_url}
          </p>
        )}
      </div>

      {/* File Upload */}
      <div>
        <label
          htmlFor={`submission-file-${taskId}`}
          className="block text-xs font-semibold text-brand-text mb-1"
        >
          {t('submissions.file_label')}
        </label>

        <input
          ref={fileInputRef}
          id={`submission-file-${taskId}`}
          type="file"
          accept={FILE_INPUT_ACCEPT}
          onChange={handleFileChange}
          className="sr-only"
        />

        {selectedFile ? (
          <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-brand-accent/60 bg-blue-50/60">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="material-icons text-lg text-brand-primary shrink-0"
                aria-hidden="true"
              >
                attach_file
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-brand-text truncate">
                  {selectedFile.name}
                </p>
                <p className="text-[11px] text-brand-muted">
                  {formatFileSize(selectedFile.size)}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearFile}
              disabled={submitting}
              aria-label={t('submissions.file_remove')}
              title={t('submissions.file_remove')}
              className="p-1 rounded text-brand-muted hover:text-status-danger hover:bg-red-50 transition-colors shrink-0"
            >
              <span className="material-icons text-lg" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={submitting}
            className="w-full px-4 py-3 rounded-lg border border-dashed border-brand-border hover:border-brand-accent bg-white text-xs font-semibold text-brand-primary inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span className="material-icons text-lg" aria-hidden="true">
              cloud_upload
            </span>
            <span>{t('submissions.file_choose')}</span>
          </button>
        )}

        <p className="mt-1.5 text-[11px] text-brand-muted">
          {t('submissions.file_allowed_hint')}
        </p>
        {fieldErrors.file && (
          <p className="mt-1 text-xs text-status-danger" role="alert">
            {fieldErrors.file}
          </p>
        )}
      </div>

      {/* Submit Action */}
      <div className="flex justify-end pt-1">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-brand-primary hover:bg-brand-primary-hover disabled:opacity-60 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors"
        >
          <span className="material-icons text-base" aria-hidden="true">
            send
          </span>
          <span>
            {submitting
              ? t('submissions.submitting')
              : t('submissions.submit_button')}
          </span>
        </button>
      </div>
    </form>
  );
}
