#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="/opt/velopitch/backups"
RETENTION_DAYS=14
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
OUT_FILE="${BACKUP_DIR}/velopitch_${TIMESTAMP}.sql.gz"

mkdir -p "${BACKUP_DIR}"
source /opt/velopitch/.env

docker compose -f /opt/velopitch/docker-compose.yml exec -T postgres   pg_dump -U "${DB_USER}" "${DB_NAME}" | gzip > "${OUT_FILE}"

# Clean local backups older than 14 days
find "${BACKUP_DIR}" -name "velopitch_*.sql.gz" -mtime +${RETENTION_DAYS} -delete

# Optional offsite sync via rclone (configure remote 'offsite' first)
if command -v rclone >/dev/null 2>&1 && rclone listremotes | grep -q "^offsite:"; then
  rclone copy "${OUT_FILE}" offsite:velopitch-backups/
fi

echo "[$(date -Is)] Backup completed: ${OUT_FILE}"
