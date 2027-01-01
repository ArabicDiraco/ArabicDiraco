# ==============================================================================
# Stage 1: Build
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.0.0 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/arabicdiraco-sdk-typescript ./packages/arabicdiraco-sdk-typescript
COPY packages/geo-guard ./packages/geo-guard
COPY apps/admin ./apps/admin

RUN pnpm install --filter @arabicdiraco/sdk... --filter @arabicdiraco/geo-guard... --filter @arabicdiraco/admin...
RUN pnpm -C packages/arabicdiraco-sdk-typescript run build
RUN pnpm -C packages/geo-guard run build
RUN pnpm -C apps/admin run build

# ==============================================================================
# Stage 2: Minimal Production Runtime
# ==============================================================================
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3001
ENV HOST=0.0.0.0
ENV NITRO_HOST=0.0.0.0
ENV NITRO_PORT=3001

COPY --from=builder --chown=node:node /app/apps/admin/.output ./.output

# The country rules live here. Mount a volume to keep them between deploys.
RUN mkdir -p .data && chown node:node .data
VOLUME /app/.data

USER node

EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3001/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["node"]
CMD [".output/server/index.mjs"]
