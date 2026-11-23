const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('./env');
const { AppError } = require('../middleware/errorHandler');

const ALLOWED_EXTENSIONS = [
  '.pdf',
  '.docx',
  '.xlsx',
  '.pptx',
  '.zip',
  '.png',
  '.jpg',
  '.jpeg',
  '.txt',
  '.md',
];

// Resolve uploads directory relative to server/ root (e.g., server/uploads)
const uploadRoot = path.resolve(__dirname, '../../', env.uploadDir);
fs.mkdirSync(uploadRoot, { recursive: true });

/**
 * Strips unsafe characters from an uploaded filename and prepends a unique prefix
 * to prevent filename collisions and directory traversal attacks.
 */
function sanitizeFilename(originalName) {
  const ext = path.extname(originalName).toLowerCase();
  const rawBase = path.basename(originalName, path.extname(originalName));

  const cleanBase = rawBase
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80) || 'file';

  const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  return `${uniqueSuffix}-${cleanBase}${ext}`;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadRoot);
  },
  filename: (req, file, cb) => {
    cb(null, sanitizeFilename(file.originalname));
  },
});

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();

  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return cb(
      new AppError(
        `Unsupported file type. Allowed extensions: ${ALLOWED_EXTENSIONS.map((e) => e.slice(1)).join(', ')}`,
        400,
        'INVALID_FILE_TYPE'
      )
    );
  }

  return cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.maxFileSizeMb * 1024 * 1024,
    files: 1,
  },
});

module.exports = {
  upload,
  uploadRoot,
  ALLOWED_EXTENSIONS,
  sanitizeFilename,
};
