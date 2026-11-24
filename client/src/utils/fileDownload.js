import apiClient from '../api/client';

export const MAX_UPLOAD_SIZE_MB = 10;
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024;

export const ALLOWED_UPLOAD_EXTENSIONS = [
  'pdf',
  'docx',
  'xlsx',
  'pptx',
  'zip',
  'png',
  'jpg',
  'jpeg',
  'txt',
  'md',
];

export const FILE_INPUT_ACCEPT = ALLOWED_UPLOAD_EXTENSIONS.map(
  (ext) => `.${ext}`
).join(',');

/**
 * Extracts a clean display filename from a stored file_path like 'uploads/1700...-report.pdf'.
 */
export function extractFilenameFromPath(filePath) {
  if (!filePath) return 'attachment';
  const parts = String(filePath).split(/[\\/]/);
  return parts[parts.length - 1] || 'attachment';
}

/**
 * Validates file extension and size client-side to match server/src/config/upload.js.
 */
export function validateSelectedFile(file) {
  if (!file) return { valid: true };

  const nameParts = String(file.name || '').toLowerCase().split('.');
  const ext = nameParts.length > 1 ? nameParts[nameParts.length - 1] : '';

  if (!ALLOWED_UPLOAD_EXTENSIONS.includes(ext)) {
    return { valid: false, reason: 'type' };
  }

  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return { valid: false, reason: 'size' };
  }

  return { valid: true };
}

/**
 * Formats byte sizes into readable KB / MB labels.
 */
export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Downloads a protected submission attachment using Axios so the Bearer JWT
 * is sent to GET /api/submissions/:id/file.
 */
export async function downloadSubmissionFile(submissionId, storedFilePath) {
  const response = await apiClient.get(`/submissions/${submissionId}/file`, {
    responseType: 'blob',
  });

  let filename = extractFilenameFromPath(storedFilePath);
  const disposition = response.headers?.['content-disposition'];
  if (disposition) {
    const match = disposition.match(/filename="?([^";]+)"?/i);
    if (match?.[1]) {
      filename = match[1];
    }
  }

  const blobUrl = window.URL.createObjectURL(new Blob([response.data]));
  const link = document.createElement('a');
  link.href = blobUrl;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
}
