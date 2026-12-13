require('dotenv').config();

const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { checkDbHealth } = require('./config/db');
const apiV1Router = require('./routes');

const app = express();
const PORT = Number(process.env.PORT) || 8080;

// --- Middleware ---
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || true,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

// --- Structured JSON Request Logger (for Cloud Logging / Test T7) ---
app.use((req, res, next) => {
  const startNs = process.hrtime.bigint();
  res.on('finish', () => {
    const latencyMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const logEntry = {
      timestamp: new Date().toISOString(),
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      latency_ms: Number(latencyMs.toFixed(2)),
    };
    console.log(JSON.stringify(logEntry));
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
app.use('/api/v1', apiV1Router);

// --- Serve Built Frontend Static Assets in Production (Docker image) ---
const publicDir = path.join(__dirname, '..', 'public');
if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path === '/health') {
      return next();
    }
    return res.sendFile(path.join(publicDir, 'index.html'));
  });
}

// --- 404 Handler for unknown API routes ---
app.use('/api/*', (req, res) => {
  res.status(404).json({
    error: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
});

// --- Centralized Error Handler (Prevents process crash on invalid input — Test T6) ---
app.use((err, req, res, next) => {
  const status = err.status || 400;
  console.error(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'error',
      method: req.method,
      path: req.originalUrl,
      status,
      message: err.message || 'Unhandled request error',
    })
  );
  res.status(status).json({
    error: err.code || 'BAD_REQUEST',
    message: err.message || 'Invalid request',
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(
      JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'info',
        message: `CourseHub backend listening on port ${PORT}`,
      })
    );
  });
}

module.exports = app;
