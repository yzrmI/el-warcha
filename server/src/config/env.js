const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const requiredVars = ['DB_HOST', 'DB_USER', 'DB_NAME', 'JWT_SECRET'];
for (const key of requiredVars) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

function stripWrappingQuotes(value) {
  const s = String(value || '').trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1).trim();
  }
  return s;
}

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === 'true' ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined,
  },
  jwtSecret: process.env.JWT_SECRET,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  maxFileSizeMb: Number(process.env.MAX_FILE_SIZE_MB) || 10,
  ai: {
    provider: (process.env.AI_PROVIDER || 'gemini').toLowerCase(),
    apiKey: process.env.AI_API_KEY || '',
    geminiApiKeys: process.env.GEMINI_API_KEYS || '',
    model: process.env.AI_MODEL || 'gemini-3.5-flash-lite',
    baseUrl: (process.env.AI_BASE_URL || 'http://localhost:11434/v1').replace(/\/+$/, ''),
    adminSecret: process.env.AI_ADMIN_SECRET || '',
  },
  smtp: {
    host: stripWrappingQuotes(process.env.SMTP_HOST),
    port: Number(process.env.SMTP_PORT) || 587,
    user: stripWrappingQuotes(process.env.SMTP_USER),
    pass: stripWrappingQuotes(process.env.SMTP_PASS),
    from: stripWrappingQuotes(process.env.SMTP_FROM) || stripWrappingQuotes(process.env.SMTP_USER) || 'no-reply@el-warcha.app',
  },
  emailApi: {
    brevoApiKey: stripWrappingQuotes(process.env.BREVO_API_KEY),
    resendApiKey: stripWrappingQuotes(process.env.RESEND_API_KEY),
    webhookUrl: stripWrappingQuotes(process.env.EMAIL_WEBHOOK_URL),
    webhookSecret: stripWrappingQuotes(process.env.EMAIL_WEBHOOK_SECRET),
  },
};

module.exports = env;
