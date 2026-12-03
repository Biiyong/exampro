@echo off
setlocal enabledelayedexpansion

REM ==============================================================================
REM CBT 46 — Hot SQLite WAL Backup Script (Windows / Docker Desktop)
REM ==============================================================================

set "BACKUP_DIR=%~dp0..\backups"
if not exist "%BACKUP_DIR%" mkdir "%BACKUP_DIR%"

for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd_HHmmss"') do set "TIMESTAMP=%%i"
set "BACKUP_FILE=cbt46_backup_%TIMESTAMP%.db"

for /f "delims=" %%c in ('docker ps -q -f "name=^cbt46-web$" 2^>nul') do set "CONTAINER_ID=%%c"

if defined CONTAINER_ID (
  echo [CBT 46] Membuat hot backup SQLite WAL dari container Docker cbt46-web...
  set "CONTAINER_TMP=/app/data/backups/%BACKUP_FILE%"
  docker exec cbt46-web node -e "const fs=require('fs'),path=require('path'),{DatabaseSync,backup}=require('node:sqlite');(async()=>{const dbPath=process.env.DB_PATH||'/app/data/cbt46.db';const outPath='%CONTAINER_TMP%';fs.mkdirSync(path.dirname(outPath),{recursive:true});const db=new DatabaseSync(dbPath,{readOnly:true});await backup(db,outPath);db.close();})().catch(e=>{console.error(e);process.exit(1);});"
  if errorlevel 1 (
    echo [ERROR] Gagal membuat hot backup di container cbt46-web.
    exit /b 1
  )
  docker cp "cbt46-web:%CONTAINER_TMP%" "%BACKUP_DIR%\%BACKUP_FILE%"
  if errorlevel 1 (
    echo [ERROR] Gagal menyalin file backup dari container.
    exit /b 1
  )
  echo [CBT 46] Backup berhasil disimpan ke: %BACKUP_DIR%\%BACKUP_FILE%
) else (
  set "LOCAL_DB=%~dp0..\data\cbt46.db"
  if not exist "!LOCAL_DB!" (
    echo [ERROR] File database lokal tidak ditemukan di: !LOCAL_DB!
    exit /b 1
  )
  echo [CBT 46] Membuat hot backup SQLite WAL lokal...
  node -e "const {DatabaseSync,backup}=require('node:sqlite');(async()=>{const db=new DatabaseSync(process.argv[1],{readOnly:true});await backup(db,process.argv[2]);db.close();})().catch(e=>{console.error(e);process.exit(1);});" "!LOCAL_DB!" "%BACKUP_DIR%\%BACKUP_FILE%"
  if errorlevel 1 (
    echo [ERROR] Gagal membuat hot backup lokal.
    exit /b 1
  )
  echo [CBT 46] Backup berhasil disimpan ke: %BACKUP_DIR%\%BACKUP_FILE%
)

endlocal
