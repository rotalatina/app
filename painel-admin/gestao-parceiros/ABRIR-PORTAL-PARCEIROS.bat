@echo off
chcp 65001 >nul
cd /d "%~dp0"
start "" "http://localhost:8080/painel-admin/gestao-parceiros/painel-parceiro/index.html"
node "%~dp0iniciar-portal-local.js" 8080
pause
