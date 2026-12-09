@echo off
echo Starting FECI Python Backend (FastAPI + Uvicorn)...
cd /d "%~dp0backend_python"
python -m uvicorn main:app --host 0.0.0.0 --port 5001 --reload
