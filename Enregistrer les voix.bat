@echo off
setlocal
cd /d "%~dp0"
title Cent jours - enregistrement des voix
set "HF_HUB_OFFLINE=1"
set "TRANSFORMERS_OFFLINE=1"
set "PYTHON=%LocalAppData%\Programs\Python\Python311\python.exe"
if not exist "%PYTHON%" set "PYTHON=python"
"%PYTHON%" -X utf8 -B voix\generer_voix.py %*
echo.
pause
endlocal
