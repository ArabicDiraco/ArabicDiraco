# ==============================================================================
# Stage 1: Build
# ==============================================================================
FROM node:24-alpine AS builder

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy root workspace manifest + lockfile
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

# Copy SDK + admin source
COPY packages/ packages/
COPY apps/admin/ apps/admin/

# Install all workspace deps and build
RUN pnpm install --frozen-lockfile
RUN pnpm -C packages/w1-sdk-typescript run build
RUN pnpm -C apps/admin run build

# ==============================================================================
# Stage 2: Minimal Production Runtime
# ==============================================================================
FROM node:24-alpine AS runner

WORKDIR /app

# Install wget for healthcheck
RUN apk add --no-cache wget

ENV NODE_ENV=production
ENV PORT=3001
ENV HOST=0.0.0.0

# Copy Nuxt output from builder
COPY --from=builder /app/apps/admin/.output /app/.output

USER node

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3001/ || exit 1

CMD ["node", ".output/server/index.mjs"]
