@echo off
REM ==============================================================================
REM CBT 46 - Windows Docker Desktop Backup Script
REM SMK NEGERI 46 JAKARTA
REM ==============================================================================

setlocal enabledelayedexpansion
for /f "tokens=2 delims==" %%I in ('wmic os get localdatetime /value') do set datetime=%%I
set TIMESTAMP=%datetime:~0,8%_%datetime:~8,6%

if not exist "backups" mkdir backups
set BACKUP_FILE=backups\cbt46_backup_%TIMESTAMP%.sql
set CONTAINER_NAME=cbt46-postgres
set DB_USER=cbt46_user
set DB_NAME=cbt46_db

echo [INFO] Starting database backup from container '%CONTAINER_NAME%'...
docker exec -t %CONTAINER_NAME% pg_dump -U %DB_USER% -d %DB_NAME% --clean --if-exists > %BACKUP_FILE%

if %ERRORLEVEL% equ 0 (
    echo [SUCCESS] Backup completed successfully!
    echo [INFO] Saved to: %BACKUP_FILE%
) else (
    echo [ERROR] Backup failed. Make sure Docker is running and '%CONTAINER_NAME%' is up.
)
pause
