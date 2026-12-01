const { z } = require('zod');
const { AppError } = require('../middleware/errorHandler');
const invitationService = require('../services/invitationService');

const createInvitationSchema = z.object({
  email: z.preprocess(
    (val) => (typeof val === 'string' && val.trim() === '' ? null : val),
    z.string().trim().email('Please provide a valid email address').nullable().optional()
  ),
  role: z.enum(['LEADER', 'MEMBER']).default('MEMBER'),
  expires_in_days: z.coerce.number().int().min(1).max(30).default(7),
});

function validateTokenParam(rawToken) {
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!token || token.length < 16 || token.length > 128) {
    throw new AppError('Invalid invitation token', 400, 'INVALID_TOKEN');
  }
  return token;
}

async function listInvitations(req, res, next) {
  try {
    const invitations = await invitationService.listProjectInvitations(
      req.projectId,
      req.get('origin')
    );
    res.status(200).json(invitations);
  } catch (err) {
    next(err);
  }
}

async function createInvitation(req, res, next) {
  try {
    const payload = createInvitationSchema.parse(req.body || {});
    const invitation = await invitationService.createInvitation(
      req.projectId,
      req.user.id,
      payload,
      req.get('origin')
    );
    res.status(201).json(invitation);
  } catch (err) {
    next(err);
  }
}

async function previewInvitation(req, res, next) {
  try {
    const token = validateTokenParam(req.params.token);
    const preview = await invitationService.getInvitationByToken(token);
    res.status(200).json(preview);
  } catch (err) {
    next(err);
  }
}

async function acceptInvitation(req, res, next) {
  try {
    const token = validateTokenParam(req.params.token);
    const result = await invitationService.acceptInvitation(token, req.user);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function declineInvitation(req, res, next) {
  try {
    const token = validateTokenParam(req.params.token);
    const result = await invitationService.declineInvitation(token, req.user);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listInvitations,
  createInvitation,
  previewInvitation,
  acceptInvitation,
  declineInvitation,
};
