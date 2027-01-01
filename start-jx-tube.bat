@echo off
title JX Tube - Ad-Free Video Streaming (Neon Green Edition)
echo Starting JX Tube...
echo.
if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
)
echo Launching Express API (:4320) and Vite UI (:5175)...
start "" cmd /c "timeout /t 3 >nul && start firefox http://localhost:5175 || start http://localhost:5175"
call npm run dev
