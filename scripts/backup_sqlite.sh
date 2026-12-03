#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# CBT 46 — Hot SQLite WAL Backup Script (Linux / macOS / WSL)
# Mendukung Docker container (cbt46-web) maupun file lokal data/cbt46.db
# ==============================================================================

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date +"%Y%m%d_%H%M%S")"
BACKUP_FILE="cbt46_backup_${TIMESTAMP}.db"
mkdir -p "$BACKUP_DIR"

if command -v docker >/dev/null 2>&1 && [ -n "$(docker ps -q -f name=^cbt46-web$ 2>/dev/null || true)" ]; then
  echo "[CBT 46] Membuat hot backup SQLite WAL dari container Docker cbt46-web..."
  CONTAINER_TMP="/app/data/backups/${BACKUP_FILE}"
  docker exec cbt46-web node -e "
    const fs = require('fs');
    const path = require('path');
    const { DatabaseSync, backup } = require('node:sqlite');
    (async () => {
      const dbPath = process.env.DB_PATH || '/app/data/cbt46.db';
      const outPath = '${CONTAINER_TMP}';
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      const db = new DatabaseSync(dbPath, { readOnly: true });
      await backup(db, outPath);
      db.close();
      console.log('Hot backup inside container OK:', outPath);
    })().catch((e) => { console.error(e); process.exit(1); });
  "
  docker cp "cbt46-web:${CONTAINER_TMP}" "${BACKUP_DIR}/${BACKUP_FILE}"
  echo "[CBT 46] Backup berhasil disimpan ke: ${BACKUP_DIR}/${BACKUP_FILE}"
else
  LOCAL_DB="${DB_PATH:-./data/cbt46.db}"
  if [ ! -f "$LOCAL_DB" ]; then
    echo "[ERROR] File database lokal tidak ditemukan di: ${LOCAL_DB}"
    exit 1
  fi
  echo "[CBT 46] Membuat hot backup SQLite WAL lokal dari ${LOCAL_DB}..."
  node -e "
    const { DatabaseSync, backup } = require('node:sqlite');
    (async () => {
      const db = new DatabaseSync('${LOCAL_DB}', { readOnly: true });
      await backup(db, '${BACKUP_DIR}/${BACKUP_FILE}');
      db.close();
    })().catch((e) => { console.error(e); process.exit(1); });
  "
  echo "[CBT 46] Backup berhasil disimpan ke: ${BACKUP_DIR}/${BACKUP_FILE}"
fi
