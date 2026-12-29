# Stage 1: Build React + Vite + TypeScript frontend PWA
FROM node:22-alpine AS frontend-builder
WORKDIR /build

COPY shared ./shared
COPY frontend/package.json frontend/package-lock.json ./frontend/
RUN cd frontend && npm ci --ignore-scripts

COPY frontend/index.html frontend/vite.config.ts frontend/tsconfig.json ./frontend/
COPY frontend/public ./frontend/public
COPY frontend/src ./frontend/src

ARG VITE_GOOGLE_CLIENT_ID=""
ARG VITE_API_BASE_URL=""
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID \
    VITE_API_BASE_URL=$VITE_API_BASE_URL

RUN cd frontend && npm run build

# Stage 2: Build Express + TypeScript backend
FROM node:22-alpine AS backend-builder
WORKDIR /build

COPY shared ./shared
COPY backend/package.json backend/package-lock.json ./backend/
RUN cd backend && npm ci

COPY backend/tsconfig.json ./backend/
COPY backend/src ./backend/src
RUN cd backend && npm run build

# Stage 3: Minimal production runtime (non-root)
FROM node:22-alpine AS runtime
WORKDIR /app/backend

ENV NODE_ENV=production \
    PORT=8080

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=backend-builder /build/backend/dist ./dist
COPY --from=frontend-builder /build/frontend/dist /app/frontend/dist

RUN mkdir -p /app/backend/uploads/profiles && chown -R node:node /app
USER node

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || '8080') + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "dist/backend/src/index.js"]
