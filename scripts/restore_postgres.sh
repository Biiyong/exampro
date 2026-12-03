#!/bin/sh
# ==============================================================================
# CBT 46 - PostgreSQL Database Restore Script for Docker
# SMK NEGERI 46 JAKARTA
# ==============================================================================

set -e

BACKUP_FILE="$1"
CONTAINER_NAME="cbt46-postgres"
DB_USER="${DB_USER:-cbt46_user}"
DB_NAME="${DB_NAME:-cbt46_db}"

if [ -z "${BACKUP_FILE}" ]; then
  echo "[ERROR] Please specify backup file to restore."
  echo "Usage: ./scripts/restore_postgres.sh <path_to_backup.sql>"
  exit 1
fi

if [ ! -f "${BACKUP_FILE}" ]; then
  echo "[ERROR] Backup file not found: ${BACKUP_FILE}"
  exit 1
fi

echo "[WARN] Restoring database will overwrite existing tables in '${DB_NAME}'!"
echo "[INFO] Restoring from: ${BACKUP_FILE} into container '${CONTAINER_NAME}'..."

# Pipe the SQL file into psql inside the PostgreSQL container
docker exec -i "${CONTAINER_NAME}" psql -U "${DB_USER}" -d "${DB_NAME}" < "${BACKUP_FILE}"

echo "[SUCCESS] Database restoration completed successfully!"
