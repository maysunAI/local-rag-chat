@echo off
cd /d "%~dp0"
echo Starting PJ55 app...
call npm start
if errorlevel 1 (
  echo.
  echo Failed to start. Screenshot the error above and show it to AI.
  pause
)
