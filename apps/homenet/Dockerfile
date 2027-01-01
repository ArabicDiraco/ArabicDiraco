# ==============================================================================
# Stage 1: Build
# ==============================================================================
FROM node:22-alpine AS builder

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@9.15.9 --activate
RUN printf 'node-linker=hoisted\n' > .npmrc

# The lock file is used when there is one.
COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml ./
COPY packages/arabicdiraco-sdk-typescript ./packages/arabicdiraco-sdk-typescript
COPY packages/geo-guard ./packages/geo-guard
COPY apps/homenet ./apps/homenet

RUN pnpm install --filter @arabicdiraco/sdk... --filter @arabicdiraco/geo-guard... --filter @arabicdiraco/homenet...
RUN pnpm -C packages/arabicdiraco-sdk-typescript run build
RUN pnpm -C packages/geo-guard run build
RUN pnpm -C apps/homenet run build

# ==============================================================================
# Stage 2: Minimal Production Runtime
# ==============================================================================
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3005
ENV HOST=0.0.0.0
# Room for 8 listing photos of 5 MB in one request.
ENV BODY_SIZE_LIMIT=42M
ENV HOMENET_UPLOAD_DIR=/data/uploads
# Country rules: Admin writes the same file, so both need the same volume here.
ENV DIRACO_GEO_CONFIG_PATH=/data/geo/geo-rules.json

COPY --from=builder --chown=node:node /app/apps/homenet/build ./build
COPY --from=builder --chown=node:node /app/apps/homenet/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages/arabicdiraco-sdk-typescript ./packages/arabicdiraco-sdk-typescript

# The local database is in .data; keep it on a volume, or use Turso.
RUN mkdir -p .data /data/uploads /data/geo && chown -R node:node .data /data

USER node

EXPOSE 3005

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3005/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["node"]
CMD ["build/index.js"]
