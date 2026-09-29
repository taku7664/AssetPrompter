@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title AssetPrompter MPD / RI 생성 도우미

where node.exe >nul 2>&1
if errorlevel 1 (
  echo [오류] Node.js를 찾지 못했습니다.
  goto :failed
)

where npx.cmd >nul 2>&1
if errorlevel 1 (
  echo [오류] npx를 찾지 못했습니다.
  goto :failed
)

node.exe "%~dp0mpd-ri-helper.mjs"
set "HELPER_RESULT=%ERRORLEVEL%"
echo.
if not "%HELPER_RESULT%"=="0" echo 작업을 완료하지 못했습니다.
echo 아무 키나 누르면 종료합니다.
pause >nul
exit /b %HELPER_RESULT%

:failed
echo.
echo 아무 키나 누르면 종료합니다.
pause >nul
exit /b 1
