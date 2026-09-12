# ==============================================================================
# Stage 1: Build
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Enable pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy root workspace manifest + lockfile
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./

# Copy SDK + web source
COPY packages/w1-sdk-typescript ./packages/w1-sdk-typescript
COPY apps/web ./apps/web

# Install workspace deps for sdk + web only, then build
RUN pnpm install --filter @w1/sdk... --filter @w1/web...
RUN pnpm -C packages/w1-sdk-typescript run build
RUN pnpm -C apps/web run build

# ==============================================================================
# Stage 2: Minimal Production Runtime
# ==============================================================================
FROM node:22-alpine AS runner

WORKDIR /app

# Install wget for healthcheck
RUN apk add --no-cache wget

ENV NODE_ENV=production
ENV PORT=3000

# Run as non-root
USER node

# Copy built SvelteKit server output
COPY --chown=node:node --from=builder /app/apps/web/build ./build
COPY --chown=node:node --from=builder /app/apps/web/package.json ./package.json
# Copy the workspace node_modules needed at runtime
COPY --chown=node:node --from=builder /app/node_modules ./node_modules

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/ || exit 1

CMD ["node", "build/index.js"]
