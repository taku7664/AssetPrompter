@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title Character MPD 검사 및 마이그레이션

set "VALIDATOR=%~dp0validate-character-mpd.mjs"
set "INPUT=%~1"
if not defined INPUT set "INPUT=%~dp0MPD.yml"

if not exist "%VALIDATOR%" (
  echo [오류] validate-character-mpd.mjs를 찾지 못했습니다.
  goto :failed
)

if not exist "%INPUT%" (
  echo [오류] 검사할 MPD를 찾지 못했습니다: %INPUT%
  goto :failed
)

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

echo 검사 대상: %INPUT%
echo 원본은 바꾸지 않고 같은 위치에 .migrated 파일과 .report.json을 만듭니다.
echo 첫 실행에서는 YAML parser를 받기 위해 인터넷 연결이 필요할 수 있습니다.
echo.

node.exe "%VALIDATOR%" "%INPUT%" --migrate
set "RESULT=%ERRORLEVEL%"

echo.
if "%RESULT%"=="0" (
  echo 형식 검증을 통과했습니다.
) else if "%RESULT%"=="1" (
  echo 마이그레이션 결과를 만들었지만 사람이 고쳐야 할 오류가 남았습니다.
) else (
  echo MPD를 읽거나 검사하지 못했습니다.
)
echo 아무 키나 누르면 종료합니다.
pause >nul
exit /b %RESULT%

:failed
echo.
echo 아무 키나 누르면 종료합니다.
pause >nul
exit /b 2
