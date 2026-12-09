@echo off
echo Starting FECI Frontend...
cd /d "%~dp0frontend"
call npm run dev
