<p align="center">
  <img src="docs/img/banner.svg" alt="Nusantara Shield · Simulator Posko SOC" width="100%">
</p>

<p align="center">
  <a href="https://pisangsisir.github.io/Nusantara-Shield-Simulator/"><img alt="Demo daring" src="https://img.shields.io/github/actions/workflow/status/pisangsisir/Nusantara-Shield-Simulator/demo.yml?branch=main&label=demo%20daring&style=flat-square&labelColor=18181b"></a>
  <img alt="Luring, tanpa server" src="https://img.shields.io/badge/luring-tanpa_server-3b82f6?style=flat-square&labelColor=18181b">
  <img alt="SHA-256 dan HMAC sungguhan" src="https://img.shields.io/badge/SHA--256_+_HMAC-sungguhan-38bdf8?style=flat-square&labelColor=18181b">
  <img alt="three.js" src="https://img.shields.io/badge/three.js-r187-a78bfa?style=flat-square&labelColor=18181b">
  <img alt="Data sintetis" src="https://img.shields.io/badge/data-sintetis-f59e0b?style=flat-square&labelColor=18181b">
  <img alt="Lisensi GPL-3.0" src="https://img.shields.io/badge/lisensi-GPL--3.0-a1a1aa?style=flat-square&labelColor=18181b">
</p>

<p align="center"><b>Latih alur insiden siber dari alarm sampai bukti terverifikasi, langsung di peramban. Tanpa server, tanpa akun.</b></p>

<p align="center">
  <a href="#-coba-sekarang">Coba</a> ·
  <a href="#-satu-insiden-lima-tahap">Alur</a> ·
  <a href="#-fitur">Fitur</a> ·
  <a href="#-cara-kerja">Cara kerja</a> ·
  <a href="#-batas-dan-etika">Batas</a> ·
  <a href="#-english">English</a>
</p>

<p align="center">
  <a href="https://pisangsisir.github.io/Nusantara-Shield-Simulator/"><img src="docs/img/tampilan-komando.webp" alt="Mode Komando: tampilan atas Posko SOC" width="100%"></a>
  <br><sub>Mode Komando di demo daring. Skenario rekaan, data sintetis. Klik untuk membuka.</sub>
</p>

> [!IMPORTANT]
> Simulator pendamping **Nusantara Shield**, *SOC* defensif luring karya tim Asa Nusantara, yang diikutkan pada Kartika Cyber Hackathon 2026 (Peserta, Kategori 02 Penangkalan). Simulator ini dibuat 17–18 November 2026, **sesudah** karya lomba dikumpulkan, dan tidak ikut dinilai.

## 🚀 Coba sekarang

| | |
|---|---|
| **Daring** | [**Buka demo**](https://pisangsisir.github.io/Nusantara-Shield-Simulator/). Tanpa pasang, di Chrome, Edge, Firefox, atau Safari. Tekan **Demo** untuk melihat alur penuh; tekan **Ambil alih** kapan saja untuk memegang kendali. |
| **Luring** | Perlu Python 3. macOS/Linux: `Jalankan-Simulator.command`. Windows: `Jalankan-Simulator.bat`. Lalu buka `http://127.0.0.1:8766/simulator/`. |

> [!NOTE]
> Membuka `index.html` langsung (`file://`) tidak jalan: peramban menolak modul JavaScript dari berkas lokal.

## 🎬 Satu insiden, lima tahap

<p align="center">
  <img src="docs/img/alur.svg" alt="Alur: Alarm, Bukti, Serah terima, Forensik, Rantai bukti, lalu AMAN" width="100%">
</p>

**1 · Alarm.** Admin rumah sakit melapor perintah asing ke pengendali genset. Posko berubah **KRITIS**.

![Tahap 1: alarm perintah asing ke genset](docs/img/tahap-1-alarm.webp)

**2 · Bukti dulu, baru putus.** Operator menahan **E**. Mesin menyegel bukti (SHA-256) lebih dulu, baru memutus jalur OT; genset tetap menyala.

![Tahap 2: bukti disegel, lalu jalur diputus](docs/img/tahap-2-bukti.webp)

**3 · Serah terima.** LAPSIT dicetak di Posko. Dansat memeriksa segel dan memarafnya, lalu kurir membawa bukti ke Satuan Atas lewat Pos Jaga.

![Tahap 3: Dansat memeriksa segel dan LAPSIT](docs/img/tahap-3-serah.webp)

**4 · Forensik.** Di Markas Satuan Atas, Analis Forensik memasang pemblokir tulis (*write-blocker*), mengakuisisi citra, lalu mencocokkan *hash* dengan catatan LAPSIT.

![Tahap 4: forensik di Satuan Atas](docs/img/tahap-4-forensik.webp)

**5 · Rantai bukti.** Layar SOC mencatat tiap serah terima: waktu, penyerah dan penerima, nomor segel, dan kamera. Bisa diunduh sebagai CSV.

![Tahap 5: riwayat rantai bukti di Layar SOC](docs/img/tahap-5-rantai.webp)

**+ CCTV.** Sepuluh kanal di dalam simulator; pilih kanal dengan tombol **1–0**.

![CCTV genset di dalam simulator](docs/img/tahap-6-cctv.webp)

## ✨ Fitur

<p align="center">
  <img src="docs/img/fitur.svg" alt="Enam fitur: tiga gaya latihan, dua insiden, rantai bukti sungguhan, alur LAPSIT, posko hidup, tanpa server" width="100%">
</p>

## 🧭 Cara kerja

```mermaid
flowchart LR
    O(["Operator"]):::hijau --> D["Dunia 3D<br/>three.js"]:::biru
    D -->|"tindakan"| M{{"mesin.js<br/>meniru server"}}:::ungu
    M --> K["WebCrypto<br/>SHA-256 · HMAC"]:::langit
    M --> A["Pemeriksa urutan<br/>putus sebelum bukti disegel: 409"]:::amber
    M -.->|"opsional"| S[("Mode Server<br/>Nusantara Shield")]:::abu

    classDef hijau fill:#0c2a1a,stroke:#22c55e,color:#dcfce7
    classDef biru fill:#0b1b33,stroke:#3b82f6,color:#dbeafe
    classDef ungu fill:#1f1637,stroke:#a78bfa,color:#ede9fe
    classDef langit fill:#082433,stroke:#38bdf8,color:#e0f2fe
    classDef amber fill:#33230a,stroke:#f59e0b,color:#fef3c7
    classDef abu fill:#18181b,stroke:#71717a,color:#e4e4e7,stroke-dasharray:4 3
```

| Sungguhan (dihitung kode di peramban) | Peragaan |
|---|---|
| Sidik jari SHA-256 dan rantai HMAC (kunci acak per sesi) | Server dan telemetri, ditiru `mesin.js` |
| Pemeriksaan urutan, mis. memutus sebelum bukti disegel ditolak (409) | Kamera CCTV, tokoh, kurir, dan seluruh dunia 3D |
| Ubah satu bita bukti lewat Terminal (`ubah-bukti`): pemulihan **DITOLAK** | Peran tim, poin latihan, dan pangkat (hiasan) |

Mode Mandiri adalah tiruan di peramban untuk belajar, bukan server. Semua data sintetis; alamat IP dari blok dokumentasi RFC 5737.

## 🔒 Batas dan etika

- Skenario rekaan. Nama satuan, rumah sakit, dan peran tidak merujuk instansi atau sistem nyata, dan proyek ini tidak berafiliasi dengan instansi mana pun.
- Yang dilatih hanya sisi bertahan: deteksi, pengamanan bukti, serah terima, dan verifikasi.
- Istilah *Tur Penilai* dan *Dewan Juri* di layar berasal dari rancangan awal untuk penilai.
- Mode Server butuh server Nusantara Shield dan tidak disertakan di sini. Kontrak API: [`docs/API-SIMULATOR.md`](docs/API-SIMULATOR.md).
- Satu perubahan sejak v13.2: catatan rekaan di layar masuk.

## 📂 Isi repositori

```text
simulator/            situs statis: HTML, modul ES, CSS, three.js (vendor/)
docs/                 panduan, riset dan rancangan, kontrak API, gambar README
keikutsertaan/        bukti keikutsertaan (sertifikat peserta)
.github/workflows/    penerbitan demo ke GitHub Pages
Jalankan-Simulator.*  peluncur luring (macOS/Linux dan Windows)
```

[Panduan lengkap](docs/PANDUAN-LENGKAP.txt) · [Riset dan rancangan](docs/RISET-DAN-RANCANGAN.md) · [Keikutsertaan](keikutsertaan/README.md) · Repositori lomba: [Nusantara-Shield](https://github.com/pisangsisir/Nusantara-Shield)

## 🇬🇧 English

**Nusantara Shield · Simulator** is a 3D training room for a defensive *SOC*, running entirely in the browser. Raise an alarm, seal the evidence (SHA-256 + HMAC through WebCrypto) *before* cutting the network path, hand it over through a courier chain, and verify it at a higher command. The scenario is fictional and all data is synthetic. It was built on 17–18 November 2026, after the contest submission, and was not judged. [Live demo](https://pisangsisir.github.io/Nusantara-Shield-Simulator/).

<p align="center">
  <sub>GPL-3.0-only (<code>three.js</code> berlisensi MIT; <code>keikutsertaan/</code> di luar lisensi) · skenario rekaan, data sintetis · dikembangkan dengan bantuan Claude (Anthropic)</sub>
</p>
