@echo off
rem Double-click launcher for the archive dashboard (all logic is in start.py)
cd /d "%~dp0"
set "PY="
py -3 -c "import sys" >nul 2>&1 && set "PY=py -3"
if not defined PY python -c "import sys" >nul 2>&1 && set "PY=python"
if not defined PY (
  echo [ERROR] Python not found. Install it from https://www.python.org
  echo         and tick "Add python.exe to PATH".
  pause
  exit /b 1
)
%PY% start.py %*
pause
