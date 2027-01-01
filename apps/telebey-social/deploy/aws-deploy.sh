#!/usr/bin/env bash
set -euo pipefail

# Deploy Telebey Social Chatbot to AWS EC2 hosts via Docker Compose.
# Primary:   AWS Singapore (ap-southeast-1)
# Secondary: AWS Stockholm (eu-north-1) & AWS Frankfurt (eu-central-1)
#
# Usage:
#   SSH_HOST=ubuntu@ec2-singapore.telebey.com AWS_REGION=ap-southeast-1 ./deploy/aws-deploy.sh
#
# SECURITY: Never put .env in git. Upload or edit /opt/telebey-social/.env directly on each server (chmod 600).

: "${SSH_HOST:?Set SSH_HOST (e.g. ubuntu@<aws-ec2-ip>)}"
AWS_REGION="${AWS_REGION:-ap-southeast-1}"
REMOTE_DIR="${REMOTE_DIR:-/opt/telebey-social}"
SCRIPT_DIR="$(cd "$(dirname "$0")/.." && pwd)"

echo "[deploy] Syncing Telebey Social Chatbot code to ${SSH_HOST}:${REMOTE_DIR} (region=${AWS_REGION})"
ssh "${SSH_HOST}" "mkdir -p ${REMOTE_DIR}"

rsync -avz --delete \
  --exclude '.env' \
  --exclude 'data/' \
  --exclude 'backups/' \
  --exclude 'node_modules/' \
  "${SCRIPT_DIR}/" "${SSH_HOST}:${REMOTE_DIR}/"

ssh "${SSH_HOST}" bash -s "${REMOTE_DIR}" "${AWS_REGION}" <<'EOF'
set -euo pipefail
REMOTE_DIR="$1"
AWS_REGION="$2"
cd "${REMOTE_DIR}"

if [ ! -f .env ]; then
  echo "[deploy] ERROR: ${REMOTE_DIR}/.env does not exist on server."
  echo "[deploy] Copy .env.example to .env on the server, add your tokens, run 'chmod 600 .env', and re-run deploy."
  exit 1
fi

chmod 600 .env

# Without these two the door for Admin stays closed, and nobody could open a backup from another server.
setting() { sed -n "s/^$1=//p" .env | tail -n 1 | tr -d "\"' \r"; }
token="$(setting ADMIN_API_TOKEN)"
if [ "${#token}" -lt 32 ]; then
  echo "[deploy] ERROR: ADMIN_API_TOKEN needs at least 32 characters. Make one with: openssl rand -hex 32"
  exit 1
fi
if [ -z "$(setting DATA_KEY)" ]; then
  echo "[deploy] ERROR: DATA_KEY is empty. Make one with: openssl rand -base64 32"
  echo "[deploy] Use the same one on every server, and keep a copy somewhere else."
  exit 1
fi

docker compose build --pull
docker compose up -d --remove-orphans

echo "[deploy] Waiting for health check..."
for i in $(seq 1 15); do
  if docker compose exec -T telebey-social node -e "fetch('http://127.0.0.1:3008/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"; then
    echo "[deploy] Healthy on region=${AWS_REGION}!"
    exit 0
  fi
  sleep 2
done

echo "[deploy] ERROR: Health check failed!"
docker compose logs --tail=50 telebey-social
exit 1
EOF
