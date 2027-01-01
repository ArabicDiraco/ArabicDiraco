FROM node:22-alpine AS builder

WORKDIR /app

RUN corepack enable && corepack prepare pnpm@10.0.0 --activate
RUN printf 'node-linker=hoisted\n' > .npmrc

COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml ./
COPY packages/arabicdiraco-sdk-typescript ./packages/arabicdiraco-sdk-typescript
COPY packages/geo-guard ./packages/geo-guard
COPY apps/crypterchat ./apps/crypterchat

RUN pnpm install --filter @arabicdiraco/sdk... --filter @arabicdiraco/geo-guard... --filter @arabicdiraco/crypterchat...
RUN pnpm -C packages/arabicdiraco-sdk-typescript run build
RUN pnpm -C packages/geo-guard run build
RUN pnpm -C apps/crypterchat run build

FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3007
ENV HOST=0.0.0.0

COPY --from=builder --chown=node:node /app/apps/crypterchat/build ./build
COPY --from=builder --chown=node:node /app/apps/crypterchat/package.json ./package.json
COPY --from=builder --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/packages/arabicdiraco-sdk-typescript ./packages/arabicdiraco-sdk-typescript
COPY --from=builder --chown=node:node /app/packages/geo-guard ./packages/geo-guard

USER node

EXPOSE 3007

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3007/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["node"]
CMD ["build/index.js"]
