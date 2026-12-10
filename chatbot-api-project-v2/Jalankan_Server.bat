@echo off
cd /d "%~dp0"
title Server RuangAPI - Port 3000
echo ====================================================
echo Menjalankan Server RuangAPI di http://localhost:3000
echo Konfigurasi AI opsional dibaca dari file .env.
echo ====================================================
start "" http://localhost:3000
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Jalankan_Server.ps1"
pause
