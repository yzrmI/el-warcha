const nodemailer = require('nodemailer');
const env = require('../config/env');

let cachedTransporter = null;

function getTransporter() {
  if (!env.smtp.host) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      auth:
        env.smtp.user || env.smtp.pass
          ? {
              user: env.smtp.user,
              pass: env.smtp.pass,
            }
          : undefined,
    });
  }
  return cachedTransporter;
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendMail({ to, subject, html, text }) {
  const transporter = getTransporter();
  if (!transporter) {
    console.warn('[emailService] SMTP_HOST not configured. Skipped email to:', to);
    return { skipped: true };
  }

  await transporter.sendMail({
    from: env.smtp.from,
    to,
    subject,
    text,
    html,
  });

  return { skipped: false };
}

async function sendPasswordResetEmail({ to, name, resetUrl }) {
  const safeName = escapeHtml(name || 'there');
  const safeUrl = escapeHtml(resetUrl);

  return sendMail({
    to,
    subject: 'El Warcha — Reset your password',
    text: `Hi ${name || ''}, reset your El Warcha password here (valid for 1 hour): ${resetUrl}`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto;color:#0f172a">
        <h2 style="color:#1e3a5f">Reset your El Warcha password</h2>
        <p>Hi ${safeName},</p>
        <p>Click the button below to set a new password. This link expires in <strong>1 hour</strong>.</p>
        <p style="margin:24px 0">
          <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#1e3a5f;color:#fff;text-decoration:none;border-radius:8px;font-weight:600">
            Reset Password
          </a>
        </p>
        <p style="font-size:12px;color:#64748b">If you didn't request this, you can safely ignore this email.</p>
      </div>
    `,
  });
}

async function sendInvitationEmail({ to, inviterName, projectName, inviteUrl }) {
  const safeInviter = escapeHtml(inviterName || 'A project leader');
  const safeProject = escapeHtml(projectName || 'a project');
  const safeUrl = escapeHtml(inviteUrl);

  return sendMail({
    to,
    subject: `El Warcha — You're invited to ${projectName}`,
    text: `${inviterName} invited you to collaborate on "${projectName}". Accept here: ${inviteUrl}`,
    html: `
      <div style="font-family:sans-serif;max-width:520px;margin:auto;color:#0f172a">
        <h2 style="color:#1e3a5f">Project Invitation</h2>
        <p><strong>${safeInviter}</strong> invited you to collaborate on <strong>${safeProject}</strong> in El Warcha.</p>
        <p style="margin:24px 0">
          <a href="${safeUrl}" style="display:inline-block;padding:12px 20px;background:#1e3a5f;color:#fff;text-decoration:none;border-radius:8px;font-weight:600">
            Accept Invitation
          </a>
        </p>
      </div>
    `,
  });
}

module.exports = {
  sendMail,
  sendPasswordResetEmail,
  sendInvitationEmail,
};
