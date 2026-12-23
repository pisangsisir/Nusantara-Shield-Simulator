# Nusantara Shield · Simulator

*Simulator* latihan 3D untuk **Nusantara Shield**, SOC defensif luring karya tim Asa Nusantara pada Kartika Cyber Hackathon 2026 (Kategori 02 Penangkalan).

Anda Operator jaga posko siber. Satu doktrin dilatih: **bukti dulu, baru putus**. Dari deteksi, pengamanan bukti, dan serah terima lewat kurir, sampai verifikasi di satuan atas.

**[Coba langsung](https://pisangsisir.github.io/Nusantara-Shield-Simulator/)**: tanpa pasang, di Chrome, Edge, Firefox, atau Safari.

## Isi

- **Tiga gaya latihan**: Tur Penilai (5–10 menit, berpemandu), Sendiri, dan Penugasan Tim.
- **Dua insiden**: Sabotase OT (genset rumah sakit) dan DDoS (portal pasien), bisa **Serentak**.
- **Rantai bukti**: sidik jari SHA-256 dan rantai HMAC log audit dihitung dengan WebCrypto. Ubah satu bita bukti lewat Terminal (`ubah-bukti`), pemulihan **DITOLAK**.
- **Alur LAPSIT**: cetak di Posko, tanda tangan Dansat, kurir, Pos Jaga, lalu verifikasi Kasi Siber di Markas Satuan Atas.
- **Posko hidup**: CCTV 10 kanal, Mode Komando, Demo Otomatis, suara 3D prosedural, dan misi triase SIEM.

## Sungguhan dan peragaan

| Sungguhan (dihitung kode di peramban) | Peragaan |
|---|---|
| Sidik jari SHA-256 dan rantai HMAC (kunci acak per sesi) | Server dan telemetri, ditiru `mesin.js` |
| Pemeriksaan urutan, mis. memutus sebelum bukti disegel ditolak (409) | Kamera CCTV, tokoh, kurir, dan seluruh dunia 3D |
| | Peran tim, poin latihan, dan pangkat (hiasan) |

Mode Mandiri adalah tiruan di peramban untuk belajar, bukan server. Semua data sintetis; alamat IP dari blok dokumentasi RFC 5737.

## Jalankan luring

Perlu Python 3. macOS/Linux: `Jalankan-Simulator.command`. Windows: `Jalankan-Simulator.bat`. Lalu buka `http://127.0.0.1:8766/simulator/`.

Membuka `index.html` langsung (`file://`) tidak jalan: peramban menolak modul JavaScript dari berkas lokal.

## Status dan batas

- Dibuat 17–18 November 2026, **sesudah** karya lomba dikumpulkan. Simulator ini tidak ikut dinilai.
- Skenario rekaan. Nama satuan, rumah sakit, dan peran tidak merujuk instansi atau sistem nyata, dan proyek ini tidak berafiliasi dengan instansi mana pun.
- Istilah *Tur Penilai* dan *Dewan Juri* di layar berasal dari rancangan awal untuk penilai.
- Mode Server butuh server Nusantara Shield dan tidak disertakan di sini. Kontrak API: [`docs/API-SIMULATOR.md`](docs/API-SIMULATOR.md).
- Satu perubahan sejak v13.2: catatan rekaan di layar masuk.
- Pengembangan dibantu Claude (Anthropic); lihat riwayat *commit*.

## Dokumen

[Panduan lengkap](docs/PANDUAN-LENGKAP.txt) · [Riset dan rancangan](docs/RISET-DAN-RANCANGAN.md) · [Keikutsertaan](keikutsertaan/README.md) · Repositori lomba: [Nusantara-Shield](https://github.com/pisangsisir/Nusantara-Shield)

## Lisensi

GPL-3.0-only, sama dengan repositori lomba. `three.js` (`simulator/vendor/`) berlisensi MIT. Folder `keikutsertaan/` bukan bagian dari lisensi.
