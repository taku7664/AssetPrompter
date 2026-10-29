@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 24.14 이상을 설치한 뒤 다시 실행하세요.
  pause
  exit /b 1
)
node scripts\launch.mjs
if errorlevel 1 pause
