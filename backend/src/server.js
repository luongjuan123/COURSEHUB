require('dotenv').config();

const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { checkDbHealth, closePool } = require('./config/db');
const apiV1Router = require('./routes');
const { mapPgError } = require('./utils/errors');

const app = express();
const PORT = Number(process.env.PORT) || 8080;
const isProduction = process.env.NODE_ENV === 'production';

// Trust Cloud Run / reverse-proxy headers for client IP resolution
app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY === 'false' ? false : 1);

// --- Security Headers ---
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  if (isProduction) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// --- CORS ---
function buildCorsOptions() {
  const raw = (process.env.CORS_ORIGIN || '').trim();
  if (!raw) {
    return {
      // Production serves frontend + backend from the same origin.
      origin: isProduction ? false : true,
      credentials: !isProduction,
    };
  }
  const allowList = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return {
    origin(origin, callback) {
      if (!origin || allowList.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  };
}

app.use(cors(buildCorsOptions()));
app.use(express.json({ limit: '1mb' }));

// --- Lightweight In-Memory Rate Limiter for Auth Endpoints ---
function createAuthRateLimiter() {
  const windowMs = Number(process.env.AUTH_RATE_WINDOW_MS) || 60_000;
  const maxRequests = Number(process.env.AUTH_RATE_MAX) || 30;
  const hits = new Map();

  return (req, res, next) => {
    if (process.env.NODE_ENV === 'test') return next();
    const now = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const entry = hits.get(ip);

    if (!entry || now >= entry.resetAt) {
      hits.set(ip, { count: 1, resetAt: now + windowMs });
      if (hits.size > 5000) {
        for (const [key, value] of hits.entries()) {
          if (now >= value.resetAt) hits.delete(key);
        }
      }
      return next();
    }

    entry.count += 1;
    if (entry.count > maxRequests) {
      return res.status(429).json({
        error: 'TOO_MANY_REQUESTS',
        message: 'Too many authentication attempts. Please try again shortly.',
      });
    }
    return next();
  };
}

// --- Structured JSON Request Logger (for Cloud Logging / Test T7) ---
app.use((req, res, next) => {
  const startNs = process.hrtime.bigint();
  res.on('finish', () => {
    const latencyMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const status = res.statusCode;
    const severity = status >= 500 ? 'ERROR' : status >= 400 ? 'WARNING' : 'INFO';
    const cleanPath = (req.originalUrl || req.path || '/').split('?')[0];
    const logEntry = {
      timestamp: new Date().toISOString(),
      severity,
      method: req.method,
      path: cleanPath,
      url: req.originalUrl,
      status,
      latency_ms: Number(latencyMs.toFixed(2)),
    };
    if (status >= 500) {
      console.error(JSON.stringify(logEntry));
    } else {
      console.log(JSON.stringify(logEntry));
    }
  });
  next();
});

// --- Health Check Endpoint (Root path /health per spec) ---
app.get('/health', async (req, res) => {
  try {
    await checkDbHealth();
    return res.status(200).json({
      status: 'ok',
      service: 'coursehub-backend',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        severity: 'ERROR',
        level: 'error',
        path: '/health',
        message: err.message,
      })
    );
    return res.status(503).json({
      status: 'error',
      service: 'coursehub-backend',
      database: 'disconnected',
      timestamp: new Date().toISOString(),
    });
  }
});

// --- API v1 Routes ---
app.use('/api/v1/auth', createAuthRateLimiter());
app.use('/api/v1', apiV1Router);

// --- Serve Built Frontend Static Assets in Production (Docker image) ---
const publicDir = path.join(__dirname, '..', 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/') || req.path === '/health') {
      return next();
    }
    return res.sendFile(path.join(publicDir, 'index.html'));
  });
}

// --- 404 Handler for unknown API routes ---
app.use(['/api', '/api/*'], (req, res) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
});

// --- Centralized Error Handler (Prevents process crash on invalid input — Test T6) ---
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  let normalized = err;
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      normalized = {
        status: 413,
        code: 'FILE_TOO_LARGE',
        message: `File exceeds maximum size of ${Number(process.env.MAX_UPLOAD_MB) || 10} MB`,
      };
    } else {
      normalized = {
        status: 400,
        code: 'UPLOAD_ERROR',
        message: err.message || 'Invalid file upload',
      };
    }
  } else if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    normalized = {
      status: 400,
      code: 'INVALID_JSON',
      message: 'Malformed JSON request body',
    };
  } else {
    const pgMapped = mapPgError(err);
    if (pgMapped) normalized = pgMapped;
  }

  const status = Number(normalized.status || normalized.statusCode) || 500;
  const isServerError = status >= 500;
  const errorCode =
    typeof normalized.code === 'string' && !/^[0-9A-Z]{5}$/.test(normalized.code)
      ? normalized.code
      : isServerError
        ? 'INTERNAL_ERROR'
        : 'BAD_REQUEST';
  const clientMessage = isServerError
    ? 'Internal server error'
    : normalized.message || 'Invalid request';

  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      severity: isServerError ? 'ERROR' : 'WARNING',
      level: isServerError ? 'error' : 'warn',
      method: req.method,
      path: (req.originalUrl || req.path || '/').split('?')[0],
      status,
      error: errorCode,
      message: err.message || 'Unhandled request error',
    })
  );

  return res.status(status).json({
    error: errorCode,
    message: clientMessage,
  });
});

if (require.main === module) {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
    console.warn(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        severity: 'WARNING',
        level: 'warn',
        message: 'JWT_SECRET is missing or shorter than 16 characters; auth endpoints will reject requests.',
      })
    );
  }

  const server = app.listen(PORT, () => {
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        severity: 'INFO',
        level: 'info',
        message: `CourseHub backend listening on port ${PORT}`,
      })
    );
  });

  const shutdown = (signal) => {
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        severity: 'INFO',
        level: 'info',
        message: `Received ${signal}, shutting down gracefully`,
      })
    );
    server.close(async () => {
      await closePool().catch(() => {});
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = app;
