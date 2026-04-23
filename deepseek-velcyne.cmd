@echo off
setlocal

set "APP_DIR=%~dp0"
cd /d "%APP_DIR%"

if exist "%APP_DIR%node_modules\.bin\electron.cmd" (
  call "%APP_DIR%node_modules\.bin\electron.cmd" . %*
  exit /b %ERRORLEVEL%
)

where electron >nul 2>nul
if %ERRORLEVEL%==0 (
  call electron . %*
  exit /b %ERRORLEVEL%
)

call npx electron . %*
exit /b %ERRORLEVEL%
