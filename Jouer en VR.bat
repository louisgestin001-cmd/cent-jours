@echo off
setlocal
cd /d "%~dp0"
title Cent jours VR
set "PYTHON=%LocalAppData%\Programs\Python\Python311\python.exe"
if not exist "%PYTHON%" set "PYTHON=python"
"%PYTHON%" -X utf8 -B tools\servir.py
if errorlevel 1 pause
endlocal
