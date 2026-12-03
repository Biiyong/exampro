@echo off
setlocal enabledelayedexpansion

REM ==============================================================================
REM CBT 46 — SQLite Restore Script (Windows / Docker Desktop)
REM Penggunaan: scripts\restore_sqlite.bat backups\cbt46_backup_YYYYMMDD_HHMMSS.db
REM ==============================================================================

if "%~1"=="" (
  echo Penggunaan: %~nx0 ^<path-ke-file-backup.db^>
  exit /b 1
)

set "BACKUP_PATH=%~1"
if not exist "%BACKUP_PATH%" (
  echo [ERROR] File backup tidak ditemukan: %BACKUP_PATH%
  exit /b 1
)

echo [CBT 46] Memverifikasi integritas file backup SQLite...
node -e "const fs=require('fs'),{DatabaseSync}=require('node:sqlite');const f=process.argv[1];const fd=fs.openSync(f,'r');const h=Buffer.alloc(16);fs.readSync(fd,h,0,16,0);fs.closeSync(fd);if(h.toString('utf8')!=='SQLite format 3\0')throw new Error('File bukan SQLite valid');const db=new DatabaseSync(f,{readOnly:true});const r=db.prepare('PRAGMA integrity_check').get();if(!r||r.integrity_check!=='ok')throw new Error('integrity_check gagal');db.close();" "%BACKUP_PATH%"
if errorlevel 1 (
  echo [ERROR] Verifikasi integritas file backup gagal. Restore dibatalkan.
  exit /b 1
)

for /f "delims=" %%c in ('docker ps -aq -f "name=^cbt46-web$" 2^>nul') do set "CONTAINER_ID=%%c"

if defined CONTAINER_ID (
  echo [CBT 46] Membuat backup pengaman sebelum restore...
  call "%~dp0backup_sqlite.bat"
  echo [CBT 46] Menghentikan sementara container cbt46-web...
  docker stop cbt46-web >nul
  docker cp "%BACKUP_PATH%" cbt46-web:/app/data/cbt46.db
  docker start cbt46-web >nul
  docker exec cbt46-web sh -c "rm -f /app/data/cbt46.db-wal /app/data/cbt46.db-shm"
  docker restart cbt46-web >nul
  echo [CBT 46] Restore database ke container cbt46-web berhasil!
) else (
  set "LOCAL_DB=%~dp0..\data\cbt46.db"
  if exist "!LOCAL_DB!" (
    call "%~dp0backup_sqlite.bat"
  )
  copy /Y "%BACKUP_PATH%" "!LOCAL_DB!" >nul
  if exist "!LOCAL_DB!-wal" del /F /Q "!LOCAL_DB!-wal"
  if exist "!LOCAL_DB!-shm" del /F /Q "!LOCAL_DB!-shm"
  echo [CBT 46] Restore database lokal ke !LOCAL_DB! berhasil!
)

endlocal
