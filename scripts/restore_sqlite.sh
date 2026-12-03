#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# CBT 46 — SQLite Restore Script with Integrity Verification
# Penggunaan: ./scripts/restore_sqlite.sh backups/cbt46_backup_YYYYMMDD_HHMMSS.db
# ==============================================================================

if [ $# -lt 1 ]; then
  echo "Penggunaan: $0 <path-ke-file-backup.db>"
  exit 1
fi

BACKUP_PATH="$1"
if [ ! -f "$BACKUP_PATH" ]; then
  echo "[ERROR] File backup tidak ditemukan: $BACKUP_PATH"
  exit 1
fi

echo "[CBT 46] Memverifikasi integritas SQLite pada $BACKUP_PATH..."
node -e "
  const fs = require('fs');
  const { DatabaseSync } = require('node:sqlite');
  const file = process.argv[1];
  const fd = fs.openSync(file, 'r');
  const hdr = Buffer.alloc(16);
  fs.readSync(fd, hdr, 0, 16, 0);
  fs.closeSync(fd);
  if (hdr.toString('utf8') !== 'SQLite format 3\0') {
    throw new Error('Header file bukan SQLite valid');
  }
  const db = new DatabaseSync(file, { readOnly: true });
  const row = db.prepare('PRAGMA integrity_check').get();
  if (!row || row.integrity_check !== 'ok') {
    throw new Error('PRAGMA integrity_check gagal');
  }
  db.close();
  console.log('[CBT 46] Verifikasi integritas OK.');
" "$BACKUP_PATH"

if command -v docker >/dev/null 2>&1 && [ -n "$(docker ps -aq -f name=^cbt46-web$ 2>/dev/null || true)" ]; then
  echo "[CBT 46] Membuat backup pengaman sebelum restore..."
  "$(dirname "$0")/backup_sqlite.sh" || true
  echo "[CBT 46] Menghentikan sementara cbt46-web untuk penggantian atomik..."
  docker stop cbt46-web >/dev/null
  docker cp "$BACKUP_PATH" cbt46-web:/app/data/cbt46.db
  docker start cbt46-web >/dev/null
  docker exec cbt46-web sh -c "rm -f /app/data/cbt46.db-wal /app/data/cbt46.db-shm" || true
  docker restart cbt46-web >/dev/null
  echo "[CBT 46] Restore ke container cbt46-web selesai."
else
  LOCAL_DB="${DB_PATH:-./data/cbt46.db}"
  mkdir -p "$(dirname "$LOCAL_DB")"
  if [ -f "$LOCAL_DB" ]; then
    "$(dirname "$0")/backup_sqlite.sh" || true
  fi
  cp "$BACKUP_PATH" "$LOCAL_DB"
  rm -f "${LOCAL_DB}-wal" "${LOCAL_DB}-shm"
  echo "[CBT 46] Restore ke database lokal (${LOCAL_DB}) selesai."
fi
