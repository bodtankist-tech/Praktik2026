@echo off
chcp 65001 >nul
cd /d "%~dp0"
set PGCLIENTENCODING=UTF8

rem --- шукаємо psql ---
set "PSQL=psql"
where psql >nul 2>&1 || for /d %%D in ("C:\Program Files\PostgreSQL\*") do set "PSQL=%%D\bin\psql.exe"

set /p PGPASSWORD=Введіть пароль користувача postgres: 

echo.
echo [1/3] Встановлення бібліотек Python...
python -m pip install -q -r requirements.txt

echo [2/3] Перевірка бази archive_db...
"%PSQL%" -U postgres -h localhost -tAc "SELECT 1 FROM pg_database WHERE datname='archive_db'" | findstr 1 >nul
if errorlevel 1 (
  echo База не знайдена - створюю і заповнюю тестовими даними...
  "%PSQL%" -U postgres -h localhost -c "CREATE DATABASE archive_db"
  "%PSQL%" -U postgres -h localhost -d archive_db -q -f sql\archive_db.sql
) else (
  echo База вже існує.
)

echo [3/3] Запуск сервера: http://127.0.0.1:8000  (зупинити - Ctrl+C)
set "DATABASE_URL=postgresql://postgres:%PGPASSWORD%@localhost:5432/archive_db"
start "" cmd /c "timeout /t 3 >nul & start http://127.0.0.1:8000"
cd app
python -m uvicorn main:app
pause
