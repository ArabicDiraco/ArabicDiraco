FROM node:22-alpine AS builder

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.0.0 --activate
RUN printf 'node-linker=hoisted\n' > .npmrc

COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml ./
COPY packages/arabicdiraco-sdk-typescript ./packages/arabicdiraco-sdk-typescript
COPY packages/geo-guard ./packages/geo-guard
COPY packages/telebey-cloud-sdk ./packages/telebey-cloud-sdk
COPY apps/telebey ./apps/telebey

RUN pnpm install --filter @arabicdiraco/sdk... --filter @arabicdiraco/geo-guard... --filter @telebey/cloud-sdk... --filter @arabicdiraco/telebey...
RUN pnpm -C packages/arabicdiraco-sdk-typescript run build
RUN pnpm -C packages/geo-guard run build
RUN pnpm -C packages/telebey-cloud-sdk run build
RUN pnpm -C apps/telebey run build

FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3006
ENV HOST=0.0.0.0
# The most in one request, for banner videos uploaded in Admin. Files for Telebey Cloud come in pieces of 1 MB.
ENV BODY_SIZE_LIMIT=26214400

COPY --from=builder --chown=node:node /app/apps/telebey/build ./build
COPY --from=builder --chown=node:node /app/apps/telebey/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages/arabicdiraco-sdk-typescript ./packages/arabicdiraco-sdk-typescript
COPY --from=builder --chown=node:node /app/packages/geo-guard ./packages/geo-guard
COPY --from=builder --chown=node:node /app/packages/telebey-cloud-sdk ./packages/telebey-cloud-sdk

# The default SQLite database lives here. Mount a volume to keep it between deploys.
RUN mkdir -p .data && chown node:node .data
VOLUME /app/.data

USER node

EXPOSE 3006

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3006/api/telebey/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["node"]
CMD ["build/index.js"]
