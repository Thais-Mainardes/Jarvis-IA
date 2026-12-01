@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Antena do Jarvis
where py >nul 2>nul && (py -3 server.py) || (python server.py)
pause
