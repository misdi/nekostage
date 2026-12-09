@echo off
setlocal
title NEKOSTAGE - build
cd /d "%~dp0"
echo ============================================
echo   NEKOSTAGE - compile nekostage.exe
echo ============================================
where cargo >nul 2>nul
if errorlevel 1 (
  echo.
  echo Rust is not installed.
  echo 1. Go to https://rustup.rs and download rustup-init.exe
  echo 2. Run it and choose option 1 ^(default^). If it offers Visual Studio Build Tools, accept.
  echo 3. Close this window and run BUILD.bat again
  echo.
  pause
  exit /b 1
)
pushd backend
cargo build --release
if errorlevel 1 (
  popd
  echo.
  echo Build FAILED. Take a screenshot of the error above.
  pause
  exit /b 1
)
popd
copy /y "backend\target\release\nekostage.exe" "nekostage.exe" >nul
echo.
echo Done: nekostage.exe is now in this folder.
if not exist ffmpeg.exe (
  echo.
  echo Note: to export video, put ffmpeg.exe in this folder
  echo ^(download "ffmpeg-release-essentials" from https://www.gyan.dev/ffmpeg/builds/ and take bin\ffmpeg.exe^).
)
echo.
pause
