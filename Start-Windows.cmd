@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
 echo Install Node.js 24 LTS from https://nodejs.org/ and try again.
 pause
 exit /b 1
)
node -e "process.exit(Number(process.versions.node.split('.')[0])>=22?0:1)"
if errorlevel 1 (
 echo Please install Node.js 24 LTS and run this file again.
 pause
 exit /b 1
)
if not exist node_modules\mongodb-memory-server-core\package.json (
 call npm ci --no-fund --no-audit
 if errorlevel 1 goto fail
)
call npm start -- --open
if errorlevel 1 goto fail
exit /b 0
:fail
echo Setup failed. Check your connection and the error above.
pause
exit /b 1
