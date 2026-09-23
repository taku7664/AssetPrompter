@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
title Character MPD / RI 생성 도우미

set "MPD_PROMPT=%~dp0character-mpd-generation-prompt.md"
set "RI_PROMPT=%~dp0character-ri-generation-prompt.md"
set "VALIDATOR=%~dp0validate-character-mpd.mjs"
set "RI_COMPILER=%~dp0compile-character-ri-input.mjs"
set "MPD_SOURCE=%~dp0MPD.source.yml"
set "MPD_OUTPUT=%~dp0MPD.yml"
set "RI_INPUT=%~dp0MPD.ri.yml"

if not exist "%MPD_PROMPT%" (
  echo [오류] character-mpd-generation-prompt.md를 찾지 못했습니다.
  goto :failed
)

if not exist "%RI_PROMPT%" (
  echo [오류] character-ri-generation-prompt.md를 찾지 못했습니다.
  goto :failed
)

if not exist "%VALIDATOR%" (
  echo [오류] validate-character-mpd.mjs를 찾지 못했습니다.
  goto :failed
)

if not exist "%RI_COMPILER%" (
  echo [오류] compile-character-ri-input.mjs를 찾지 못했습니다.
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

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -Command "$text = [System.IO.File]::ReadAllText($env:MPD_PROMPT, [System.Text.Encoding]::UTF8); Set-Clipboard -Value $text" >nul 2>&1
if errorlevel 1 (
  echo [오류] MPD 생성용 프롬프트를 클립보드에 복사하지 못했습니다.
  goto :failed
)

echo.
echo [1/4] MPD 생성용 템플릿 프롬프트를 클립보드에 복사했습니다.
echo 대상 이미지를 이 프롬프트와 같이 첨부해 MPD를 산출하세요.
:wait_mpd_done
set "ANSWER="
set /p "ANSWER=MPD 산출을 마쳤으면 Y, 취소하려면 N을 입력하고 Enter를 누르세요. [Y/N] "
if /I "%ANSWER%"=="N" goto :cancelled
if /I not "%ANSWER%"=="Y" (
  echo Y 또는 N만 입력하세요. 삐 소리는 나지 않습니다.
  goto :wait_mpd_done
)

:save_mpd
echo.
echo [2/4] 산출한 MPD의 YAML 코드 블록 전체를 클립보드에 복사하세요.
echo Y를 누르면 원문을 MPD.source.yml로 보존하고 현재 Character MPD Authoring Template 규격을 자동으로 검사합니다.
echo 검사와 마이그레이션을 통과한 결과만 MPD.yml에 저장합니다.
set "ANSWER="
set /p "ANSWER=클립보드 복사를 마쳤으면 Y, 취소하려면 N을 입력하고 Enter를 누르세요. [Y/N] "
if /I "%ANSWER%"=="N" goto :cancelled
if /I not "%ANSWER%"=="Y" (
  echo Y 또는 N만 입력하세요. 삐 소리는 나지 않습니다.
  goto :save_mpd
)

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -Command "$content = Get-Clipboard -Raw; if ([string]::IsNullOrWhiteSpace($content)) { exit 10 }; $content = $content.Trim(); $content = [regex]::Replace($content, '(?i)\A```(?:yaml|yml)?[ \t]*\r?\n', ''); $content = [regex]::Replace($content, '\r?\n```[ \t]*\z', ''); if ($content -notmatch '\Aformat:\s*assetprompter_mpd\s*(?:\r?\n|\z)') { exit 11 }; $lf = [char]10; $content = $content -replace '\r\n?', $lf; [System.IO.File]::WriteAllText($env:MPD_SOURCE, $content.TrimEnd() + $lf, [System.Text.UTF8Encoding]::new($false))" >nul 2>&1
set "CLIPBOARD_RESULT=%ERRORLEVEL%"
if not "%CLIPBOARD_RESULT%"=="0" (
  echo.
  if "%CLIPBOARD_RESULT%"=="10" echo [오류] 클립보드가 비어 있습니다.
  if "%CLIPBOARD_RESULT%"=="11" echo [오류] 클립보드에서 format: assetprompter_mpd로 시작하는 YAML을 찾지 못했습니다.
  if not "%CLIPBOARD_RESULT%"=="10" if not "%CLIPBOARD_RESULT%"=="11" echo [오류] 클립보드를 읽거나 MPD.source.yml을 저장하지 못했습니다. 오류 코드: %CLIPBOARD_RESULT%
  echo MPD.yml은 바꾸지 않았습니다. 결과의 YAML 코드 블록을 다시 복사하세요.
  goto :save_mpd
)

echo.
echo 현재 Character MPD Authoring Template 규격을 검사하고 필요한 필드를 마이그레이션합니다.
node.exe "%VALIDATOR%" "%MPD_SOURCE%" --migrate --output "%MPD_OUTPUT%"
if errorlevel 1 (
  echo.
  echo [오류] MPD가 현재 Character MPD Authoring Template 규격 검사를 통과하지 못했습니다.
  echo MPD.source.yml과 화면 오류를 확인한 뒤 결과를 다시 복사하세요.
  goto :save_mpd
)

echo.
echo 검증을 통과한 MPD.yml을 저장했습니다.
echo 모델 원문은 MPD.source.yml, 제거값은 MPD.report.json에 남겼습니다.

echo.
echo RI 생성에 필요한 값만 MPD.ri.yml로 컴파일합니다.
node.exe "%RI_COMPILER%" "%MPD_OUTPUT%" --output "%RI_INPUT%"
if errorlevel 1 (
  echo [오류] RI 실행 입력을 만들지 못했습니다.
  goto :failed
)

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -Command "$prompt = [System.IO.File]::ReadAllText($env:RI_PROMPT, [System.Text.Encoding]::UTF8); $riInput = [System.IO.File]::ReadAllText($env:RI_INPUT, [System.Text.Encoding]::UTF8).Trim(); $marker = '{여기에 RI 실행 입력 YAML 전체를 붙여 넣기}'; if (-not $prompt.Contains($marker)) { exit 12 }; Set-Clipboard -Value $prompt.Replace($marker, $riInput)" >nul 2>&1
if errorlevel 1 (
  echo [오류] RI 생성용 프롬프트에 MPD.ri.yml을 넣지 못했습니다.
  goto :failed
)

echo.
echo [3/4] 경량 RI 실행 입력을 포함한 생성용 템플릿 프롬프트를 클립보드에 복사했습니다.
echo 대상 이미지를 이 프롬프트와 같이 첨부해 RI를 산출하세요.
:wait_ri_done
set "ANSWER="
set /p "ANSWER=RI 산출을 마쳤으면 Y, 취소하려면 N을 입력하고 Enter를 누르세요. [Y/N] "
if /I "%ANSWER%"=="N" goto :cancelled
if /I not "%ANSWER%"=="Y" (
  echo Y 또는 N만 입력하세요. 삐 소리는 나지 않습니다.
  goto :wait_ri_done
)

echo.
echo [4/4] 원본 Reference와 결과물을 나란히 놓고 결과물이 제대로 나왔는지 확인하세요.
echo 확인을 마쳤으면 아무 키나 누르세요.
pause >nul
exit /b 0

:cancelled
echo.
echo 작업을 취소했습니다. 아무 키나 누르면 종료합니다.
pause >nul
exit /b 0

:failed
echo.
echo 아무 키나 누르면 종료합니다.
pause >nul
exit /b 1
