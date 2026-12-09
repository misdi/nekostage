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
  echo Rust belum terpasang.
  echo 1. Buka https://rustup.rs lalu download rustup-init.exe
  echo 2. Jalankan, pilih opsi 1 ^(default^). Kalau ditawari Visual Studio Build Tools, setujui.
  echo 3. Tutup jendela ini, buka lagi BUILD.bat
  echo.
  pause
  exit /b 1
)
pushd backend
cargo build --release
if errorlevel 1 (
  popd
  echo.
  echo Build GAGAL. Screenshot pesan error di atas.
  pause
  exit /b 1
)
popd
copy /y "backend\target\release\nekostage.exe" "nekostage.exe" >nul
echo.
echo Selesai: nekostage.exe sudah ada di folder ini.
if not exist ffmpeg.exe (
  echo.
  echo Catatan: untuk export video, taruh ffmpeg.exe di folder ini
  echo ^(download "ffmpeg-release-essentials" dari https://www.gyan.dev/ffmpeg/builds/ , ambil bin\ffmpeg.exe^).
)
echo.
pause
