@echo off
setlocal
cd /d "%~dp0"
title Sentro - Branch Management System

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org and run this file again.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing root tools...
  call npm install || goto :fail
)

if not exist "server\prisma\dev.db" (
  echo First run: installing dependencies and creating the demo database. This takes a few minutes...
  call npm run setup || goto :fail
) else (
  call node scripts\setup-env.js
  call npm run prisma:push --prefix server || goto :fail
  if exist "server\prisma\add-food-demo.ts" (
    pushd server
    call npx tsx prisma\add-food-demo.ts
    if exist "prisma\import-cafe-amor-equipment.ts" call npx tsx prisma\import-cafe-amor-equipment.ts
    popd
  )
)

echo.
echo Starting the app. Your browser will open http://localhost:5173 in a few seconds.
echo Keep this window open while testing. Press Ctrl+C to stop.
echo.
start "" /b cmd /c "timeout /t 8 /nobreak >nul & start http://localhost:5173"
call npm run dev
goto :eof

:fail
echo.
echo Setup failed. Scroll up to see the error.
pause
exit /b 1
