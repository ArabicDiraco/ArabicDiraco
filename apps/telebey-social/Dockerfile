FROM node:22-slim

WORKDIR /app

# The program runs as a user that owns nothing but its data, so whoever gets in can't change the program itself.
RUN groupadd -r -g 999 telebey && useradd -r -u 999 -g telebey telebey \
  && mkdir -p /app/data /app/backups \
  && chown telebey:telebey /app/data /app/backups \
  && chmod 700 /app/data /app/backups

COPY package.json ./
COPY config ./config
COPY src ./src
COPY scripts ./scripts

USER 999:999

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3008 \
    ADMIN_PORT=3009 \
    SOCIAL_DB_PATH=/app/data/telebey-social.sqlite \
    BACKUP_DIR=/app/backups

EXPOSE 3008

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3008) + '/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]

CMD ["node", "src/server.mjs"]
