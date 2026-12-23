#!/bin/bash
# Simulator Latihan Nusantara Shield - Mode Mandiri (macOS/Linux)
# Menyajikan folder ini hanya di 127.0.0.1 (tidak terbuka ke jaringan).
cd "$(dirname "$0")" || exit 1
PORT=8766
URL="http://127.0.0.1:$PORT/simulator/"
if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 tidak ditemukan. Pasang Python 3 dari python.org, lalu jalankan ulang."; read -r -p "Tekan Enter untuk keluar"; exit 1
fi
echo "Simulator berjalan di $URL"
echo "Tutup jendela ini (atau Ctrl+C) untuk berhenti."
( sleep 1; if command -v open >/dev/null; then open "$URL"; elif command -v xdg-open >/dev/null; then xdg-open "$URL"; fi ) &
exec python3 -m http.server "$PORT" --bind 127.0.0.1
