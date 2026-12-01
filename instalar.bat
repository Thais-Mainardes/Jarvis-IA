@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Instalar Jarvis
where py >nul 2>nul && (py -3 instalar.py) || (python instalar.py)
echo.
pause
