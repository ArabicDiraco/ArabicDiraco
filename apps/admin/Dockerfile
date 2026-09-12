# ==============================================================================
# Stage 1: Build & Prune
# ==============================================================================
FROM node:24-alpine AS builder

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy root workspace and lockfile
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY packages/ packages/
COPY apps/admin/ apps/admin/

# Install dependencies and build
RUN pnpm install --frozen-lockfile
RUN pnpm -C packages/w1-sdk-typescript run build
RUN pnpm -C apps/admin run build

# ==============================================================================
# Stage 2: Production Minimal Runtime
# ==============================================================================
FROM node:24-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3001
ENV HOST=0.0.0.0

# Copy output from builder
COPY --from=builder /app/apps/admin/.output /app/.output

USER node

EXPOSE 3001

CMD ["node", ".output/server/index.mjs"]
