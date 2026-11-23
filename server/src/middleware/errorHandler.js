class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_SERVER_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
  }
}

function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route ${req.method} ${req.originalUrl} not found`,
    code: 'NOT_FOUND',
  });
}

function errorHandler(err, req, res, next) {
  // Handle malformed JSON bodies
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Invalid JSON payload',
      code: 'INVALID_JSON',
    });
  }

  // Handle Multer upload errors (e.g., file > 10 MB or unexpected field)
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: 'Uploaded file exceeds the maximum allowed size limit',
        code: 'FILE_TOO_LARGE',
      });
    }

    return res.status(400).json({
      error: err.message || 'File upload failed',
      code: 'UPLOAD_ERROR',
    });
  }

  // Handle Zod input validation errors
  if (err.name === 'ZodError') {
    const issues = err.issues || err.errors || [];
    const firstIssue = issues[0];
    const field = firstIssue?.path?.length ? `${firstIssue.path.join('.')}: ` : '';
    const message = firstIssue ? `${field}${firstIssue.message}` : 'Validation failed';

    return res.status(400).json({
      error: message,
      code: 'VALIDATION_ERROR',
    });
  }

  // Handle MySQL duplicate key errors (e.g., duplicate email)
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      error: 'A record with this unique value already exists',
      code: 'DUPLICATE_ENTRY',
    });
  }

  // Handle expected application errors
  if (err instanceof AppError || err.isOperational) {
    return res.status(err.statusCode || 500).json({
      error: err.message,
      code: err.code || 'APPLICATION_ERROR',
    });
  }

  // Log unexpected errors on the server, return generic message to client
  console.error('[Unhandled Error]', err);
  return res.status(500).json({
    error: 'Internal server error',
    code: 'INTERNAL_SERVER_ERROR',
  });
}

module.exports = { AppError, notFoundHandler, errorHandler };
