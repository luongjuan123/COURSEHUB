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
RUN if [ -f package-lock.json ]; then npm ci; else npm install --no-package-lock --no-audit --no-fund; fi

COPY frontend/ ./
# Empty VITE_API_BASE_URL makes the SPA use same-origin relative /api/v1 & /health
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

# --- Stage 2: Existing backend dependencies, shared with explicit DB tools ---
FROM node:20-alpine AS backend-dependencies
WORKDIR /app
COPY backend/package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --omit=dev; else npm install --omit=dev --no-package-lock --no-audit --no-fund; fi

# --- Optional target: PostgreSQL 16 backup/restore and database initialization ---
FROM postgres:16-alpine AS db-tools
RUN apk add --no-cache libstdc++
COPY --from=backend-dependencies /usr/local/bin/node /usr/local/bin/node
WORKDIR /app
COPY --from=backend-dependencies /app/node_modules ./node_modules
COPY backend/db/init.sql backend/db/seed.sql backend/db/seed-demo.cjs backend/db/operations.cjs ./db/
USER postgres
ENTRYPOINT ["node", "db/operations.cjs"]
CMD ["help"]

# --- Final/default stage: Production Backend + Static Frontend ---
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
RUN addgroup -S app && adduser -S app -G app
COPY --from=backend-dependencies /app/package.json ./
COPY --from=backend-dependencies /app/node_modules ./node_modules
COPY backend/src ./src
# Explicit DB initialization tools; never invoked automatically by the server.
COPY backend/db/init.sql backend/db/seed.sql backend/db/seed-demo.cjs backend/db/operations.cjs ./db/
COPY --from=frontend-builder /frontend/dist ./public

RUN chown -R app:app /app
USER app

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
