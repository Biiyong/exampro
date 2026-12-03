#!/bin/sh
# ==============================================================================
# CBT 46 - PostgreSQL Database Backup Script for Docker
# SMK NEGERI 46 JAKARTA
# ==============================================================================

set -e

TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_DIR="./backups"
BACKUP_FILE="${BACKUP_DIR}/cbt46_backup_${TIMESTAMP}.sql"
CONTAINER_NAME="cbt46-postgres"
DB_USER="${DB_USER:-cbt46_user}"
DB_NAME="${DB_NAME:-cbt46_db}"

mkdir -p "${BACKUP_DIR}"

echo "[INFO] Starting database backup for '${DB_NAME}' from container '${CONTAINER_NAME}'..."

# Run pg_dump inside the PostgreSQL container
docker exec -t "${CONTAINER_NAME}" pg_dump -U "${DB_USER}" -d "${DB_NAME}" --clean --if-exists > "${BACKUP_FILE}"

echo "[SUCCESS] Database backup completed successfully!"
echo "[INFO] Backup file saved to: ${BACKUP_FILE}"
echo "[INFO] File size: $(ls -lh "${BACKUP_FILE}" | awk '{print $5}')"
