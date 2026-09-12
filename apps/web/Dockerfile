# Multi-stage production build for W1.com SvelteKit Web Application
FROM node:22-alpine AS builder

WORKDIR /app

# Enable pnpm
RUN corepack enable && corepack prepare pnpm@latest --activate

# Copy workspace configs
COPY pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY packages/w1-sdk-typescript ./packages/w1-sdk-typescript
COPY apps/web ./apps/web

# Install all workspace dependencies and build SDK and Web app
RUN pnpm install --filter @w1/sdk... --filter @w1/web...
RUN pnpm -C packages/w1-sdk-typescript run build
RUN pnpm -C apps/web run build

# Runtime stage
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

# Run as non-root user
USER node

# Copy built server assets
COPY --chown=node:node --from=builder /app/apps/web/build ./build
COPY --chown=node:node --from=builder /app/apps/web/package.json ./package.json
COPY --chown=node:node --from=builder /app/node_modules ./node_modules

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/ || exit 1

CMD ["node", "build/index.js"]
