# ==============================================================================
# CourseHub Cloud — Multi-stage Production Dockerfile (TV4)
# ==============================================================================
# Build: docker build -t coursehub-cloud:v1.0 .
# Run:   docker run --env-file .env -p 8080:8080 coursehub-cloud:v1.0
# ==============================================================================

# --- Stage 1: Build Frontend (React + Vite) ---
FROM node:20-alpine AS frontend-builder
WORKDIR /frontend

COPY frontend/package*.json ./
RUN if [ -f package-lock.json ]; then npm ci; else npm install --no-audit --no-fund; fi

COPY frontend/ ./
# Empty VITE_API_BASE_URL makes the SPA use same-origin relative /api/v1 & /health
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

# --- Stage 2: Production Runtime (Node.js Backend + Static Frontend) ---
FROM node:20-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=8080

# Create non-root user for container security
RUN addgroup -S app && adduser -S app -G app

COPY backend/package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev --no-audit --no-fund; fi

COPY backend/src ./src
COPY --from=frontend-builder /frontend/dist ./public

RUN chown -R app:app /app
USER app

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:8080/health || exit 1

CMD ["node", "src/server.js"]
