@echo off
title ICISE Calendar 2027 - ByBlackPhoenix
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js 18+ is required: https://nodejs.org & pause & exit /b 1)
if not exist dist\index.html (
  echo Building the website...
  if not exist node_modules call npm install --no-audit --no-fund || (pause & exit /b 1)
  call npm run build || (pause & exit /b 1)
)
if not exist server\admin.json (echo. & echo First run: choose the admin password for THIS computer. & node server\set-password.js || (pause & exit /b 1))
node server\server.js
pause
