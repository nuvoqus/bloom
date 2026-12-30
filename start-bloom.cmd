@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Bloom needs Node.js. Install the LTS version from https://nodejs.org and try again.
  pause
  exit /b 1
)
call npm install --no-audit --no-fund
if errorlevel 1 goto failed
call npm run build
if errorlevel 1 goto failed
start "" http://localhost:3000
call npm start
if errorlevel 1 goto failed
exit /b 0
:failed
echo Something went wrong. Copy the text above to Claude.
pause
