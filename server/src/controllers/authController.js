const { z } = require('zod');
const authService = require('../services/authService');

const registerSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Valid email address is required').max(191),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  preferred_language: z.enum(['fr', 'en']).optional().default('fr'),
  gdpr_consent: z.boolean().refine((val) => val === true, {
    message: 'GDPR consent must be accepted to register',
  }),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required'),
});

const updateProfileSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120).optional(),
  avatar_url: z.string().trim().max(500).nullable().optional(),
  preferred_language: z.enum(['fr', 'en']).optional(),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Valid email address is required').max(191),
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(16, 'Invalid reset token').max(128),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

async function register(req, res, next) {
  try {
    const validated = registerSchema.parse(req.body);
    const result = await authService.registerUser(validated);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const validated = loginSchema.parse(req.body);
    const result = await authService.loginUser(validated);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function getMe(req, res) {
  res.status(200).json(req.user);
}

async function updateMe(req, res, next) {
  try {
    const validated = updateProfileSchema.parse(req.body);
    const updatedUser = await authService.updateUserProfile(req.user.id, validated);
    res.status(200).json(updatedUser);
  } catch (err) {
    next(err);
  }
}

async function deleteMe(req, res, next) {
  try {
    await authService.deleteUserAccount(req.user.id, req.ip);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

async function forgotPassword(req, res, next) {
  try {
    const { email } = forgotPasswordSchema.parse(req.body || {});
    await authService.requestPasswordReset(email, req.get('origin'));
    res.status(200).json({
      message: 'If an account exists for that email, a reset link has been sent.',
    });
  } catch (err) {
    next(err);
  }
}

async function resetPassword(req, res, next) {
  try {
    const { token, password } = resetPasswordSchema.parse(req.body || {});
    await authService.resetPassword(token, password, req.ip);
    res.status(200).json({ message: 'Password updated successfully.' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  getMe,
  updateMe,
  deleteMe,
  forgotPassword,
  resetPassword,
};
