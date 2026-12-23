# Riset dan Rancangan *Warroom* SOC Nusantara Shield

Status 17 November 2026 (v5). Tahap 1 dilengkapi; Tahap 2 dan 3 sebagian besar terlaksana.

## Tahap 1 · Temuan riset

| Kenyataan SOC | Sumber | Mekanik *game* | Fitur Nusantara Shield yang diperagakan |
|---|---|---|---|
| Kebijakan respons insiden harus menetapkan peran dan kewenangan, termasuk siapa yang berhak memutus aset | NIST SP 800-61r3, final April 2025, profil CSF 2.0 ([NIST](https://nvlpubs.nist.gov/nistpubs/specialpublications/nist.sp.800-61r3.pdf), [ulasan draf](https://industrialcyber.co/nist/nist-releases-sp-800-61r3-draft-on-cybersecurity-incident-response-recommendations-for-public-comment/)) | Hanya Operator yang boleh menahan **EKSEKUSI ISOLASI**; Pengamat ditolak (403) | Peran Operator/Pengamat diperiksa server |
| Analis dibagi berjenjang: L1 triase, L2 penyelidikan dan penahanan, L3 forensik; insiden besar dikoordinasi seorang *Incident Commander*; catatan serah terima giliran jaga penting. Pola umum, bukan standar baku | [Intezer](https://intezer.com/guides/ai-soc/soc-tiers-explained), [CoddyKit](https://www.coddykit.com/courses/cyber_security/the-soc-and-its-tiers-8894417.md), [Open Exam Prep](https://open-exam-prep.com/study-guides/ec-council-csa/security-operations-management/soc-overview-workflow) | Gaya **Penugasan Tim**: pemain memutuskan di posko, tiga anggota tim bergerak | Belum ada di server (peta jalan); di *game* berlabel peragaan |
| Penanganan bukti digital punya empat tahap (identifikasi, pengumpulan, akuisisi, preservasi) dan dua peran: penanggap pertama (DEFR) dan spesialis (DES); rantai penguasaan wajib terdokumentasi | ISO/IEC 27037:2012 ([ringkasan](https://www.iso27001security.com/html/27037), [ulasan](https://truescreen.io/articles/iso-27037-digital-evidence-standard/)) | Petugas Bukti mengambil paket bersegel dan menyerahkannya ke kurir; sidik jari dicatat tiap pindah tangan | Brankas Bukti, SHA-256, log audit berantai HMAC |
| Banjir peringatan: survei 282 pimpinan keamanan mencatat rata-rata 960 peringatan per hari, sekitar 40% tidak sempat diselidiki | Survei Prophet Security 2025 ([ringkasan](https://www.prophetsecurity.ai/blog/6-key-takeaways-from-the-ai-in-soc-survey-report), [The Hacker News](https://thehackernews.com/2025/09/the-state-of-ai-in-soc-2025-insights.html)) | Antrean insiden dengan prioritas tingkat risiko (belum dibangun di *game*) | Tingkat risiko v6 |
| OT: keselamatan di atas segalanya; tindakan pengamanan yang mengganggu keselamatan tidak dapat diterima. Proses diturunkan bertahap ke operasi manual | NIST SP 800-82 Rev. 3, final 28 September 2023 ([CSRC](https://csrc.nist.gov/News/2023/nist-publishes-sp-800-82-revision-3)); kutipan dan uraian dari ulasan sekunder ([NHI Mgmt Group](https://nhimg.org/ot-incident-response-guide)) | Genset tidak pernah dimatikan; jalur kantor ke zona kendali yang diputus, genset pindah ke kendali lokal; teknisi memastikan di lokasi | Playbook Sabotase OT server (langkah 2 dan 5) |
| Peraturan BSSN 1/2024 tentang Pengelolaan Insiden Siber ditetapkan 10 Januari 2024, diundangkan 18 Januari 2024 (BN 2024 No. 43), melaksanakan Pasal 17 Perpres 82/2022 tentang PIIV, dan mencabut Peraturan BSSN 10/2020 tentang TTIS | [peraturan.go.id](https://www.peraturan.go.id/files/peraturan-bssn-no-1-tahun-2024.pdf), [pasal.id](https://pasal.id/peraturan/perban/peraturan-bssn-no-1-tahun-2024) | Setiap kasus menghasilkan LAPSIT dengan tenggat 1 × 24 jam | LAPSIT dengan pemeriksaan isi wajib |
| *Serious game* keamanan siber dinilai menarik dan efektif, tetapi evaluasi HackLearn menyebut perancah pembelajaran (*scaffolding*) sebagai bagian yang perlu diperbaiki | Katsantonis dan Mavridis, *International Journal of Serious Games* 8(3), 2021 ([DOI](https://doi.org/10.17083/ijsg.v8i3.437)) | Tur Penilai berpemandu tiga babak; gaya Sendiri sebagai latihan bebas | — |

Belum diverifikasi: bunyi persis Pasal 15 dan Pasal 18 ayat (6) huruf b Peraturan BSSN 1/2024 (acuan diambil dari dokumen proyek), dan ISA/IEC 62443 (berbayar; tidak dibaca langsung).

Pemeriksaan 23 Desember 2026 atas ringkasan halaman [pasal.id](https://pasal.id/peraturan/perban/peraturan-bssn-no-1-tahun-2024) (bukan salinan resmi): Pasal 15 mengatur pelaporan Insiden Siber (tenggat 1 × 24 jam untuk insiden pada IIV, isi minimal laporan); Pasal 18 ayat (6) huruf b mengatur pengumpulan dan pemeliharaan bukti Insiden Siber. Urutan **bukti dulu, baru putus** tidak tertera pada ringkasan itu, jadi diperlakukan sebagai pilihan rancangan proyek, bukan bunyi pasal. Bunyi persis tetap perlu dicek pada salinan resmi.

## Tahap 2 · Rancangan

1. **Dua gaya latihan.** *Sendiri* (semua langkah dijalankan pemain, untuk merasakan doktrin) dan *Penugasan Tim* (pemain di posko; Petugas Bukti, Teknisi OT, dan Perwira Penghubung berjalan sendiri dan melapor lewat radio).
2. **Yang tidak bisa didelegasikan:** keputusan isolasi dan pemulihan tetap di tangan Operator (tombol ditahan). Tim hanya menjalankan langkah lapangan.
3. **Kejujuran:** setiap langkah tim memanggil loket yang sama; server mencatatnya atas akun Operator. Panel Tim berlabel *peragaan* dan menyebut peta jalan.
4. **Antrean kasus:** dua insiden bisa berjalan serentak; prioritas P1 (genset, keselamatan pasien) dan P2 (portal, ada kontinjensi loket). Pusat Keputusan bertindak atas kasus yang sedang difokus (Tab).
5. **Bukti fisik vs digital:** Sabotase OT diantar segera ke kurir; DDoS cukup rantai penguasaan digital di Brankas.
6. **Tur Penilai:** babak 1 coba jalan pintas (409), babak 2 bukti dulu baru putus, babak 3 DDoS masuk saat genset belum beres dan pemain membagi tugas ke tim; ditutup layar "sungguhan vs peragaan".
7. **Berikutnya (belum dibangun):** `ransomware` dan `backup_dimatikan`; *post-processing*; penilaian skor.

## Tahap 3 · Yang sudah dikerjakan
- v5: skenario **DDoS** (Ruang Jaringan, rak jaringan, meja Layanan Informasi, grafik trafik), **antrean kasus**, **Tur Penilai**, pilihan **Kualitas** (Rendah/Seimbang/Tinggi) dan penghitung fps.
- `mesin.js` diperluas ke beberapa insiden; aturannya disalin dari server (jalankan_soar, tandai_manual, syarat_pemulihan, _cek_laporan), tidak dilonggarkan.
- Uji otomatis v5: Serentak dan Tur Penilai tamat di Mode Mandiri dan Mode Server; alur lama (Sendiri, Penugasan Tim) tetap tamat.
- Gaya **Penugasan Tim** (tombol 1, 2, 3; panel Tim; laporan radio; penolakan bila syarat belum terpenuhi, misalnya bukti belum disegel).
- Uji otomatis: gaya Tim tamat di Mode Mandiri dan Mode Server; gaya Sendiri tetap tamat 9 langkah.

## Inspirasi visual: video demo *game* simulator jaringan dan keamanan siber
Diamati dari video demo resmi di YouTube (15 menit) dan satu video pendek dari kanal yang sama, 17 November 2026. Yang diambil sebagai pola, bukan aset atau nama:
- kamera orang pertama dengan tangan terlihat → **V** beralih FPS/TPS, tangan memegang flashdisk atau LAPSIT;
- panel langkah dengan penjelasan "Why?" per langkah → baris **Mengapa?** di setiap tugas, berisi alasan doktrin;
- XP dan pangkat → poin latihan dan pangkat (hiasan, bukan nilai server);
- petunjuk konteks "[E] … | [B] Device Info" → **B** info perangkat;
- poster tips di dinding → poster doktrin posko;
- membuka kabinet rak dan memeriksa port → pintu rak Ruang Jaringan terayun terbuka saat didekati, port berkedip merah selama banjir trafik.
Yang tidak diambil: materi uji penetrasi dan latihan serangan (di luar batas defensif proyek).

## Inspirasi: aplikasi gudang 3D bergaya *strategy game*
Unggahan LinkedIn tentang aplikasi gudang 3D: setiap objek bisa diklik untuk status langsung, ada bilah KPI, dan tampilan 3D hanya lapisan di atas model data biasa. Diterapkan sebagai **Mode Komando** (K): penanda status per ruang, kartu status, dan bilah KPI dari data `/api/telemetri` yang sama.

## Koreksi realisme (17 November 2026)
- Pos jaga memeriksa surat jalan dan segel fisik, bukan sidik jari digital; sidik jari dihitung ulang di markas lewat pemblokir tulis.
- Pengawalan melekat tidak dipakai; cukup penjagaan di gerbang (pos jaga dengan palang pintu).

## Tambahan v10

- **Misi triase SIEM**: lima alarm sintetis (RFC 5737), perintah penyelidikan berkeluaran tetap, putusan ABAIKAN / BLOKIR IP / ESKALASI. Melatih pemilahan positif palsu sebelum eskalasi; semua defensif, tanpa muatan serangan.
- **Bilah LEVEL/XP** diturunkan dari poin latihan yang sudah ada; hiasan permainan, bukan nilai server.
- **Serah terima fisik**: kurir turun dari kendaraan dan menyerahkan koper bukti ke Kasi Siber; rantai penguasaan tercatat.
- **Ruang Jaringan dan RS Kesdam** diperkaya perangkat yang bisa dijelaskan (E). Menara antena ditempatkan di luar gedung timur agar tidak menembus dinding.
- **Sengaja tidak dibuat**: lab uji penetrasi dan akademi serangan ofensif.

## Tambahan v11

- **CCTV 10 kanal** sepanjang rantai bukti, dinding pantau di posko, kanal bisa diperbesar. Kamera berada di dalam simulator; bukan rekaman sungguhan.
- **Riwayat insiden** otomatis: waktu, penyerah, penerima, nomor segel, dan kamera untuk setiap perpindahan bukti; bisa diunduh CSV.
- **Satu Pos Jaga** menggantikan dua pos agar alur kurir lebih ringkas.
- **Pemblokir tulis**: Analis Forensik memasang perangkat, lalu menjalankan `lsblk`, `dcfldd`, `sha256sum -c`, dan alat peragaan `verify-lapsit`.
  - Koreksi teknis dari usulan awal: `sha256sum -c` mencocokkan citra dengan sidik jari **dari LAPSIT posko** (`bukti.sha256`), bukan dengan log hash yang baru dibuat `dcfldd` (itu sama dengan mencocokkan diri sendiri).
  - `verify-lapsit` **menyimpulkan** VALID/INVALID dari log hash dan segel; ia tidak menerima `--integrity VALID` sebagai masukan.
- **Pemulihan genset tidak menunggu kurir**: keselamatan pasien lebih dulu. Setelah insiden ditutup, tugas berlanjut ke "Pantau verifikasi di Satuan Atas".

## Tambahan v13

### Temuan riset dan penerapannya

- **Campuran suara berbasis bus dan prioritas.** Praktik mixing gim: kelompokkan bunyi ke bus, tetapkan urutan prioritas, lalu terapkan *ducking* (bunyi latar turun cepat saat bunyi penting, pulih perlahan). Diterapkan: bus Ambien, Efek, Alarm; Ambien turun ke 30 % saat alarm belum diterima, pulih ±2,5 detik setelah **X**. Sumber: [Bugnet: mixing game audio](https://bugnet.io/blog/how-to-mix-game-audio-so-nothing-drowns-out), [Game Developer: ducking](https://gamedeveloper.com/audio/bonus-feature-game-audio-theory-ducking-).
- **Bunyi prosedural tanpa berkas.** Derau putih + filter *biquad* + osilator cukup untuk dengung AC, kipas rak, ketikan, derit, dan gemeresik. Diterapkan di `suara.js`, semuanya dibangkitkan peramban. Sumber: [MDN Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Web_audio_spatialization_basics), [O'Reilly: Web Audio API, bab 6](https://www.oreilly.com/library/view/web-audio-api/9781449332679/ch06.html).
- **Spasialisasi.** `PannerNode` dan pendengar (*listener*) yang mengikuti posisi tokoh dan arah kamera memberi arah dan jarak bunyi. Diterapkan untuk ketikan analis, langkah, telepon, printer, brankas, pena, dan radio. Sumber: [MDN: spatialization basics](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Web_audio_spatialization_basics).
- **Kebijakan *autoplay*.** Peramban memblokir audio sampai ada interaksi; konteks audio dibuat atau dilanjutkan pada klik atau tombol pertama. Sudah dipatuhi. Sumber: [Dinogame: sound in browser games](https://dinogame.gg/blog/how-to-add-sound-to-browser-game/).
- **Kelelahan alarm (*alarm fatigue*).** Istilah ini berasal dari dunia rumah sakit dan kini dikenal di SOC. Alarm terus-menerus membuat analis kebal. Diterapkan: alarm bisa diterima (**X**), lalu hanya berdenyut pelan tiap 6 detik. Sumber: [Vectra: alert fatigue](https://www.vectra.ai/topics/alert-fatigue).
- **Antisipasi dan *staging* (12 prinsip animasi).** Gerak pendahulu (memutar roda kunci sebelum pintu terbuka, menunduk sebelum menandatangani) dan penataan adegan membuat penonton paham tanpa teks. Diterapkan di animasi brankas, printer, dan Dansat; kamera Sutradara mendekat ke adegan. Sumber: [Game Developer: 12 principles in games](https://www.gamedeveloper.com/production/the-12-principles-of-animation-in-video-games).
- **Antarmuka diegetik.** Informasi yang menyatu di dunia gim (papan nama di dada, dokumen bertanda tangan di meja, LED brankas) membantu pemain pemula. Studi VR menemukan antarmuka diegetik menaikkan kinerja pemain pemula. Dewan Juri adalah pemula di gim ini. Sumber: [Marre dkk., IJHCI](https://www.scribd.com/document/720024655/Marreetal-IJHCI-Pre-Print), [Wayline: diegetic interfaces](https://www.wayline.io/blog/diegetic-interfaces-game-design).
- **Tata letak ruang kendali.** ISO 11064-3/-4 mengatur susunan stasiun kerja, layar bersama di luar meja, dan jalur sirkulasi personel; ISO 11064-6 mencakup lingkungan akustik. Diterapkan: tiga stasiun sejajar menghadap dinding layar bersama, lorong ±2 m, Ruang Server lebih bising daripada Posko. Sumber: [ISO 11064-3 (ANSI)](https://webstore.ansi.org/Standards/ISO/ISO110641999), [ISO 11064-6](https://www.iso.org/standard/39713.html).

### Keputusan desain

- **Papan nama berisi nama peran**, bukan nama orang: Dewan Juri perlu tahu fungsi, bukan identitas. Tanpa lambang, pangkat, atau tulisan satuan.
- **v13.1: dua lapis identitas.** Gelembung peran di atas kepala untuk jarak jauh (pola penanda nama di gim simulasi; teks bertumpuk diredam: yang terdekat ke kamera menang). Pelat nama hitam-putih di dada kanan untuk jarak dekat, sejajar bidang dada, huruf balok dipadatkan agar setinggi mungkin. Pelat tetap terekam CCTV karena bagian seragam; gelembung tidak.
- **v13.2: LAPSIT asli ikut kurir.** Laporan ke satuan atas keluar setelah ditandatangani Dansat; staf tidak mengirim cetakan yang belum ditandatangani. Rangkap boleh, asal dibuat bersama aslinya dan ikut ditandatangani (tembusan), bukan cetakan kedua yang melewati Dansat. Kurir membawa naskah asli dan bukti bersama, lalu menyerahkannya langsung ke penerima. Dasar terbuka: Pedoman Minu Kemhan (Permenhan 16/2009; Permenhan 4/2012 Pasal 16), definisi naskah asli, tembusan, dan tugas kurir. Doktrin internal TNI yang tertutup tidak dipakai.
- **Batas keterbacaan yang jujur**: pada kamera TPS bawaan (jarak 8,5 m) teks dada kecil; jelas pada jarak dekat, mode FPS, kamera CCTV, dan saat kamera Sutradara mendekat.
- **Animasi berbasis waktu** (`tween` + `tunda`): ikut kecepatan Demo dan tombol Jeda, tidak bergantung fps.
