const fs = require('fs/promises');
const { z } = require('zod');
const { AppError } = require('../middleware/errorHandler');
const submissionService = require('../services/submissionService');

const createSubmissionSchema = z.object({
  comment: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().max(5000, 'Comment is too long').nullable().optional()
  ),
  link_url: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z
      .string()
      .trim()
      .max(500, 'link_url must be at most 500 characters')
      .url('link_url must be a valid URL (including http:// or https://)')
      .refine(
        (url) => url.startsWith('http://') || url.startsWith('https://'),
        'link_url must start with http:// or https://'
      )
      .nullable()
      .optional()
  ),
});

const reviewSubmissionSchema = z
  .object({
    decision: z.enum(['ACCEPTED', 'REJECTED'], {
      errorMap: () => ({ message: 'decision must be either ACCEPTED or REJECTED' }),
    }),
    review_comment: z.preprocess(
      (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
      z.string().trim().max(5000, 'Review comment is too long').nullable().optional()
    ),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'REJECTED' && !data.review_comment) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['review_comment'],
        message: 'review_comment is required when decision is REJECTED',
      });
    }
  });

async function cleanupUploadedFile(file) {
  if (!file || !file.path) return;
  try {
    await fs.unlink(file.path);
  } catch (cleanupErr) {
    if (cleanupErr.code !== 'ENOENT') {
      console.error('[Upload Cleanup Error]', cleanupErr.message);
    }
  }
}

async function listSubmissions(req, res, next) {
  try {
    const submissions = await submissionService.listTaskSubmissions(req.taskId);
    res.status(200).json(submissions);
  } catch (err) {
    next(err);
  }
}

async function createSubmission(req, res, next) {
  try {
    const payload = createSubmissionSchema.parse(req.body || {});
    const filePath = req.file ? `uploads/${req.file.filename}` : null;

    if (!payload.comment && !payload.link_url && !filePath) {
      throw new AppError(
        'Provide at least a comment, a link_url, or an uploaded file',
        400,
        'EMPTY_SUBMISSION'
      );
    }

    const submission = await submissionService.createSubmission(req.taskId, req.user, {
      comment: payload.comment ?? null,
      link_url: payload.link_url ?? null,
      file_path: filePath,
    });

    res.status(201).json(submission);
  } catch (err) {
    // Delete any uploaded file from disk if validation or DB insert failed
    await cleanupUploadedFile(req.file);
    next(err);
  }
}

async function reviewSubmission(req, res, next) {
  try {
    const payload = reviewSubmissionSchema.parse(req.body || {});
    const result = await submissionService.reviewSubmission(
      req.submissionId,
      req.user,
      payload,
      req.ip
    );

    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function downloadSubmissionFile(req, res, next) {
  try {
    const { absolutePath, filename } = await submissionService.getSubmissionFileInfo(
      req.submissionId
    );
    res.download(absolutePath, filename);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listSubmissions,
  createSubmission,
  reviewSubmission,
  downloadSubmissionFile,
};
