@echo off
title PTU PhD Admission System
echo ============================================================
echo Starting PTU PhD Admission System (Backend + Frontend)
echo ============================================================
echo.
echo Application starting at: http://127.0.0.1:8000
echo Swagger API Docs at:     http://127.0.0.1:8000/docs
echo.
cd /d "%~dp0"
python -m uvicorn app.main:app --app-dir backend --reload --port 8000
pause
