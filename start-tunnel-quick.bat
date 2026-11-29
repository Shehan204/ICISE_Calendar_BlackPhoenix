@echo off
title Cloudflare quick tunnel - ICISE Calendar
where cloudflared >nul 2>nul || (echo cloudflared not found. Install it with:  winget install --id Cloudflare.cloudflared & pause & exit /b 1)
echo.
echo Exposing ONLY the public, read-only calendar (port 8080).
echo Your link = the https://....trycloudflare.com address below + /ByBlackPhoenix/
echo (A quick-tunnel address changes every time. Use a named tunnel for a permanent link.)
echo.
cloudflared tunnel --url http://localhost:8080
pause
