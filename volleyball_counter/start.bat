@echo off
cd /d "%~dp0"
call setup.bat
if errorlevel 1 goto fail
set PORT=5000
".venv\Scripts\python.exe" app.py --open
:fail
pause
