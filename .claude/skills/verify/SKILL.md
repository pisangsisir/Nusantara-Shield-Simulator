---
name: verify
description: "Periksa perubahan Simulator dengan menguji aturan urutan doktrin dan menjalankan demo di peramban. Pakai sebelum menyatakan selesai untuk perubahan di simulator/."
user-invocable: true
---

Dari akar repo.

## 1. Cek otomatis (±1-2 menit)

```bash
node .claude/skills/verify/cek_simulator.js /tmp/sim-ui
```

Menguji `mesin.js` (hak akses, tahan, bukti dulu, bukti diubah, log audit), lalu menjalankan Demo Otomatis sampai bukti tersegel.
**Buka dan lihat** `bukti-tersegel.png`. Butuh Node dan Playwright (sudah ada di sesi cloud Claude Code).

## 2. Coba patahkan perubahanmu

- Masuk sebagai Pengamat dan coba bertindak.
- Lepas tombol **E** sebelum bilah penuh.
- Lewat Terminal: `ubah-bukti`, lalu coba pulihkan.
- Muat ulang halaman di tengah insiden.
- Layar sempit dan teks diperbesar (A+).

Aturan di `mesin.js` disalin dari server Nusantara Shield. Bila aturan server berubah, samakan.

## 3. Laporkan

Tulis apa yang dijalankan dan hasilnya. Langkah yang dilewati ditulis "tidak dijalankan".
