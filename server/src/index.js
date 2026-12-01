const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');

const env = require('./config/env');
const { testConnection } = require('./config/db');
const aiKeyManager = require('./services/aiKeyManager');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const projectRoutes = require('./routes/projectRoutes');
const {
  projectInvitationRoutes,
  invitationRoutes,
} = require('./routes/invitationRoutes');
const {
  projectMiniProjectRoutes,
  miniProjectRoutes,
} = require('./routes/miniProjectRoutes');
const {
  projectTaskRoutes,
  taskRoutes,
} = require('./routes/taskRoutes');
const {
  taskSubmissionRoutes,
  submissionRoutes,
} = require('./routes/submissionRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const aiRoutes = require('./routes/aiRoutes');

const app = express();

// 1. Security headers (relax CSP in local HTTP dev so Swagger UI loads cleanly)
app.use(
  helmet({
    contentSecurityPolicy: env.nodeEnv === 'production' ? undefined : false,
  })
);

// 2. Flexible CORS supporting configured client URL, localhost, and Vercel domains
const allowedOrigins = env.clientUrl ? env.clientUrl.split(',').map((s) => s.trim()) : [];
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      try {
        const hostname = new URL(origin).hostname;
        if (
          env.clientUrl === '*' ||
          allowedOrigins.includes(origin) ||
          hostname === 'localhost' ||
          hostname === '127.0.0.1' ||
          hostname.endsWith('.vercel.app')
        ) {
          return callback(null, true);
        }
      } catch {
        // ignore parsing errors
      }
      return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);

// 3. Parse incoming JSON request bodies
app.use(express.json({ limit: '1mb' }));

// 4. Rate limiting on /api/auth/* to prevent brute-force attacks
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many authentication attempts. Please try again later.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
});
app.use('/api/auth', authLimiter);

// 5. Mount Swagger UI serving docs/openapi.yaml at /api-docs
const openApiPath = path.resolve(__dirname, '../../docs/openapi.yaml');
const swaggerDocument = YAML.load(openApiPath);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// 6. Health check route (verifies Express + MySQL pool)
app.get('/api/health', async (req, res, next) => {
  try {
    await testConnection();
    res.status(200).json({ status: 'ok', database: 'connected' });
  } catch (err) {
    next(err);
  }
});

// Feature routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/projects', projectInvitationRoutes);
app.use('/api/projects', projectMiniProjectRoutes);
app.use('/api/projects', projectTaskRoutes);
app.use('/api/invitations', invitationRoutes);
app.use('/api/mini-projects', miniProjectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/tasks', taskSubmissionRoutes);
app.use('/api/submissions', submissionRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/ai', aiRoutes);

// 7. 404 & global error handling (must remain last)
app.use(notFoundHandler);
app.use(errorHandler);

async function startServer() {
  try {
    await testConnection();
    console.log(`[DB] Connected to MySQL database "${env.db.database}"`);

    await aiKeyManager.syncKeysFromEnv();
    aiKeyManager.startDailyKeyResetScheduler();

    app.listen(env.port, () => {
      console.log(`[Server] El warcha API running at http://localhost:${env.port}/api`);
      console.log(`[Docs]   Swagger UI available at http://localhost:${env.port}/api-docs`);
    });
  } catch (err) {
    console.error('[Startup Error] Could not connect to MySQL:', err.message);
    process.exit(1);
  }
}

startServer();
