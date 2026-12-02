const nodemailer = require('nodemailer');
const env = require('../config/env');

let cachedTransporter = null;

/**
 * Parses a "Display Name <email@domain>" or plain "email@domain" string.
 */
function parseFromAddress(rawFrom) {
  const cleaned = String(rawFrom || '').replace(/^["']+|["']+$/g, '').trim();
  const angleMatch = cleaned.match(/^(.*?)<([^<>@\s]+@[^<>@\s]+)>$/);
  if (angleMatch) {
    return {
      name: angleMatch[1].replace(/^["']+|["']+$/g, '').trim() || 'El Warcha',
      email: angleMatch[2].trim(),
    };
  }
  const emailMatch = cleaned.match(/([^\s<>]+@[^\s<>]+)/);
  if (emailMatch) {
    return { name: 'El Warcha', email: emailMatch[1].trim() };
  }
  return { name: 'El Warcha', email: env.smtp.user || 'no-reply@el-warcha.app' };
}

function getTransporter() {
  if (!env.smtp.host) return null;
  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtp.host,
      port: env.smtp.port,
      secure: env.smtp.port === 465,
      connectionTimeout: 6000,
      greetingTimeout: 6000,
      socketTimeout: 8000,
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

async function sendViaBrevo({ to, subject, html, text }) {
  const sender = parseFromAddress(env.smtp.from);
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': env.emailApi.brevoApiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender,
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Brevo API error ${res.status}: ${body.slice(0, 200)}`);
  }
}

async function sendViaResend({ to, subject, html, text }) {
  const sender = parseFromAddress(env.smtp.from);
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.emailApi.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: `${sender.name} <${sender.email}>`,
      to: [to],
      subject,
      html,
      text,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Resend API error ${res.status}: ${body.slice(0, 200)}`);
  }
}

async function sendViaWebhook({ to, subject, html, text }) {
  const sender = parseFromAddress(env.smtp.from);
  const res = await fetch(env.emailApi.webhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    redirect: 'follow',
    body: JSON.stringify({
      secret: env.emailApi.webhookSecret || undefined,
      fromName: sender.name,
      to,
      subject,
      html,
      text,
    }),
    signal: AbortSignal.timeout(12000),
  });

  const rawText = await res.text().catch(() => '');
  if (!res.ok) {
    throw new Error(`Email webhook error ${res.status}: ${rawText.slice(0, 200)}`);
  }

  try {
    const parsed = JSON.parse(rawText);
    if (parsed && (parsed.ok === false || parsed.status === 'error')) {
      throw new Error(parsed.error || parsed.message || 'Email webhook returned an error');
    }
  } catch (err) {
    if (err instanceof SyntaxError) return;
    throw err;
  }
}

async function sendMail({ to, subject, html, text }) {
  if (env.emailApi.webhookUrl) {
    await sendViaWebhook({ to, subject, html, text });
    return { skipped: false, transport: 'webhook' };
  }

  if (env.emailApi.brevoApiKey) {
    await sendViaBrevo({ to, subject, html, text });
    return { skipped: false, transport: 'brevo' };
  }

  if (env.emailApi.resendApiKey) {
    await sendViaResend({ to, subject, html, text });
    return { skipped: false, transport: 'resend' };
  }

  const transporter = getTransporter();
  if (!transporter) {
    console.warn('[emailService] No email transport configured. Skipped email to:', to);
    return { skipped: true };
  }

  const sender = parseFromAddress(env.smtp.from);
  const sendPromise = transporter.sendMail({
    from: `"${sender.name}" <${sender.email}>`,
    to,
    subject,
    text,
    html,
  });
  sendPromise.catch(() => {});

  let timer;
  try {
    await Promise.race([
      sendPromise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('SMTP send timed out after 8000ms')), 8000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }

  return { skipped: false, transport: 'smtp' };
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
