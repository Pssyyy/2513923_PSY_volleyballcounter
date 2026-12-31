@echo off
title Volley
cd /d "%~dp0"
echo Starting Volley... Please wait.
call setup.bat
if errorlevel 1 goto fail
".venv\Scripts\python.exe" phone.py
if not errorlevel 1 exit /b 0
:fail
pause
