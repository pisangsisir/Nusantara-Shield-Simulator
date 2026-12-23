# Acuan API untuk Simulator (Nusantara Shield v6)

Ringkasan loket yang dipakai `sim.js` di Mode Server. Mode Mandiri meniru sebagian loket ini di `mesin.js`.
Di repositori ini hanya Mode Mandiri yang dapat dijalankan; server Nusantara Shield tidak disertakan.
Semua data latihan sintetis; alamat IP dari blok dokumentasi RFC 5737.

## Masuk dan keadaan
| Metode | Jalur | Isi / catatan |
|---|---|---|
| POST | `/api/login` | `{nama, sandi}` → `{token, nama, peran, wajib_ganti}`. Peran: `operator`, `pengamat` |
| GET | `/api/health` | `{status:"ok"}`; dipakai untuk mendeteksi Mode Server |
| GET | `/api/telemetri` | `postur.tingkat` (aman/waspada/kritis), `layanan[]` (+`insiden.langkah_selesai`), `forensik.insiden.<layanan>.bukti.{nomor,sha256}`, `kpi.mttc_rata`, `peristiwa[{seq,waktu,tingkat,pesan}]` |

## Insiden latihan
| Metode | Jalur | Isi / catatan |
|---|---|---|
| POST | `/api/simulasi` | `{layanan_id, skenario}`; skenario: `ransomware`, `backup_dimatikan`, `ddos`, `sabotase_ot` |
| POST | `/api/tahan` | `{layanan_id, tujuan:"isolasi"}`, ditahan ≥ 0,5 detik → token tahan |
| POST | `/api/soar/jalankan` | `{layanan_id, aksi, tahan}`; aksi: `isolasi` (bukti diamankan otomatis lebih dulu), `pulihkan` (tindakan pemulihan skenario), atau id tindakan: OT `putus_jalur_ot`, `cabut_akses_teknisi`, `pulihkan_jalur_ot`; DDoS `blokir_ip`, `mode_hemat`, `normalkan_kapasitas`. Tindakan pemutus wajib token tahan; memutus sebelum bukti disegel → **409** |
| POST | `/api/playbook/langkah` | `{layanan_id, indeks, selesai}`; langkah manual (mis. cek fisik, evaluasi) |
| POST | `/api/pulihkan` | menutup insiden; sidik jari bukti dicocokkan ulang, tidak cocok → **409** |
| POST | `/api/reset-demo` | mengatur ulang data latihan; menolak menghapus kejadian sungguhan |

## Bukti, laporan, audit
| Metode | Jalur | Isi / catatan |
|---|---|---|
| GET | `/api/bukti` | daftar bukti tersegel |
| GET | `/api/bukti/{nomor}/serahkan` | paket serah terima (zip, terenkripsi untuk satuan atasan) |
| GET | `/api/lapsit` | LAPSIT (PDF) |
| GET | `/api/audit`, `/api/audit/verifikasi` | log audit berantai HMAC dan pemeriksaannya |
| POST | `/api/jalan-pintas` | `{percobaan:"log_diubah"|"bukti_diubah"}`: lab "Coba Jalan Pintas", tidak menyentuh posko sungguhan |

## Dipakai simulator
`listrik` + `sabotase_ot` (genset) dan `imigrasi` + `ddos` (portal pasien).

## Layanan contoh (`layanan_id`, nama rekaan untuk latihan)
`imigrasi` (Portal Layanan Pasien RSPAD), `perizinan` (Portal Pemasok Alkes Kesdam), `pajak` (Keuangan Markas),
`kesehatan` (RS Kesdam · SIMRS), `listrik` (Genset & Catu Daya RS Kesdam, OT), `logistik` (Gudang Logistik Kesdam).

## Aturan yang tidak boleh diubah oleh simulator
- Bukti dulu, baru putus. Urutan ini pilihan rancangan proyek: Peraturan BSSN 1/2024 Pasal 18 ayat (6) huruf b mengatur pengumpulan dan pemeliharaan bukti, bukan urutannya (lihat catatan di `RISET-DAN-RANCANGAN.md`).
- Tolakan 403/409/428 ditampilkan apa adanya; simulator tidak boleh mengarang jawaban server.
- Mode Mandiri wajib berlabel **peragaan**.
