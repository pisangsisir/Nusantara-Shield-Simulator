# Simulator · Produk

## Masalah

Doktrin **bukti dulu, baru putus** sulit dipahami dari dokumen saja. Simulator melatihnya sebagai alur
yang dijalani: alarm, segel bukti, serah terima, forensik, rantai bukti. Tanpa memasang server.

## Pengguna

- Operator yang berlatih alur insiden.
- Penilai atau pengajar yang ingin melihat doktrin ditegakkan (gaya Tur Penilai).

## Prinsip

1. **Aturan sama dengan server.** Urutan dan teks penolakan disalin dari Nusantara Shield.
2. **Jujur soal peragaan.** Jawaban Mode Mandiri diberi label "peragaan".
3. **Luring.** Tanpa CDN, akun, atau permintaan keluar.
4. **Rekaan.** Satuan, rumah sakit, dan data tidak merujuk instansi nyata.
5. **Hanya sisi bertahan.**

## Bukan lingkup

Bukan server Nusantara Shield. Mode Mandiri tidak punya Brankas terenkripsi, LAPSIT PDF, akun, atau
penyimpanan disk. Bukan alat keamanan dan tidak boleh dipakai sebagai kendali akses.

## Target terukur (usulan)

Patokan diukur 26 Desember 2026 di mesin cloud; di laptop lambat angkanya akan lebih besar.

| Ukuran | Patokan | Target | Cara ukur |
|---|---|---|---|
| Layar masuk tampil | 73 ms (median 5×) | < 1 detik | Chromium headless, server lokal |
| Ukuran folder `simulator/` | 1,16 MB | ≤ 2 MB | `du -sb simulator` |
| Doktrin ditegakkan | semua langkah skill `verify` lulus | tetap lulus | `node .claude/skills/verify/cek_simulator.js` |
