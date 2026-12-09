@echo off
TITLE PTU PhD Unified Application - Launch All Modules
COLOR 0B
powershell -ExecutionPolicy Bypass -NoProfile -File "%~dp0start_all_modules.ps1"
pause
