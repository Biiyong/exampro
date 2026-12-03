@echo off
REM ==============================================================================
REM CBT 46 - Windows Docker Desktop Restore Script
REM SMK NEGERI 46 JAKARTA
REM ==============================================================================

if "%~1"=="" (
    echo [ERROR] Masukkan path file backup SQL yang ingin di-restore.
    echo Penggunaan: scripts\restore_postgres.bat backups\cbt46_backup_YYYYMMDD_HHMMSS.sql
    pause
    exit /b 1
)

set BACKUP_FILE=%~1
set CONTAINER_NAME=cbt46-postgres
set DB_USER=cbt46_user
set DB_NAME=cbt46_db

if not exist "%BACKUP_FILE%" (
    echo [ERROR] File backup tidak ditemukan: %BACKUP_FILE%
    pause
    exit /b 1
)

echo [WARN] Proses ini akan menimpa data yang ada di database '%DB_NAME%'!
echo [INFO] Melakukan restore dari %BACKUP_FILE% ke kontainer %CONTAINER_NAME%...

docker exec -i %CONTAINER_NAME% psql -U %DB_USER% -d %DB_NAME% < "%BACKUP_FILE%"

if %ERRORLEVEL% equ 0 (
    echo [SUCCESS] Database berhasil dipulihkan dari backup!
) else (
    echo [ERROR] Proses restore gagal. Periksa status kontainer Docker.
)
pause
