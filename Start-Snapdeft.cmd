@echo off
title Snapdeft
rem Double-click to open the Snapdeft website on this computer. Keep the window that opens; closing it stops the site.
set "WEB=%~dp0..\deftly-unslop\web"
if not exist "%WEB%\package.json" (echo Could not find "%WEB%" & pause & exit /b 1)
curl -s -o nul -m 60 http://localhost:3002/ && goto open
echo Starting Snapdeft...
start "Snapdeft website - keep open" /min /d "%WEB%" cmd /k "npm run dev -- -p 3002"
curl -s -o nul --retry 60 --retry-delay 2 --retry-connrefused -m 60 http://localhost:3002/ && goto open
echo Snapdeft did not start. Look at the other window for the reason.
pause
exit /b 1
:open
start "" http://localhost:3002/
