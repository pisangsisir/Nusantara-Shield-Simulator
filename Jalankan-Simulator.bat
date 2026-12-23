@echo off
REM Simulator Latihan Nusantara Shield - Mode Mandiri (Windows)
REM Menyajikan folder ini hanya di 127.0.0.1 (tidak terbuka ke jaringan).
cd /d "%~dp0"
set PORT=8766
set URL=http://127.0.0.1:%PORT%/simulator/
where py >nul 2>nul && (set PY=py -3) || (set PY=python)
%PY% --version >nul 2>nul || (echo Python 3 tidak ditemukan. Pasang dari python.org lalu jalankan ulang. & pause & exit /b 1)
echo Simulator berjalan di %URL%
echo Tutup jendela ini untuk berhenti.
start "" /min powershell -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process '%URL%'"
%PY% -m http.server %PORT% --bind 127.0.0.1
