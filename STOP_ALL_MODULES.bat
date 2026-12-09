@echo off
TITLE PTU PhD Unified Application - Stop All Modules
COLOR 0C

echo ===============================================================================
echo               STOPPING ALL PTU Ph.D. UNIFIED SERVICES (4 MODULES)
echo ===============================================================================
echo.
echo Freeing port 8000 (Module 1 Admission & Registration)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8000 "') do taskkill /F /PID %%a 2>nul

echo Freeing port 5000 (Module 2 Backend POE-RP)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":5000 "') do taskkill /F /PID %%a 2>nul

echo Freeing port 5173 (Module 2 Frontend POE-RP)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":5173 "') do taskkill /F /PID %%a 2>nul

echo Freeing port 5001 (Module 3 Backend Interview & DRC)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":5001 "') do taskkill /F /PID %%a 2>nul

echo Freeing port 3000 (Module 3 Frontend Interview & DRC)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":3000 "') do taskkill /F /PID %%a 2>nul

echo Freeing port 5002 (Module 4 Scholar Management & Qualifying Exam)...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":5002 "') do taskkill /F /PID %%a 2>nul

echo.
echo All Ph.D. application services for all 4 modules stopped.
pause
