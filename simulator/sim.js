// SPDX-License-Identifier: GPL-3.0-only
// Simulator Latihan Nusantara Shield (orang ketiga).
// Dua mode, diberi label jelas di layar:
//  - Mode Server: KLIEN SUNGGUHAN. Setiap aksi memanggil loket server Nusantara Shield yang sama dengan dasbor;
//    penolakan server (409, 403, 428) ditampilkan apa adanya.
//  - Mode Mandiri: tanpa server. Loket diganti mesin peragaan di peramban (mesin.js) yang meniru aturan urutan
//    server dengan kriptografi sungguhan (WebCrypto). Setiap jawabannya diberi label "peragaan".
// Luring penuh: three.js disimpan di vendor/, tanpa CDN, huruf, atau gambar dari luar.
import * as THREE from "./vendor/three.min.js";
import { MesinPeragaan } from "./mesin.js";
import { Suara } from "./suara.js";
import { teksturUbin, teksturLantaiAngkat, teksturBeton, teksturRumput, teksturDinding, bahan, LayarGrafik, kursi, mejaKerja, printer, rakServer, brankas,
  sakelarDinding, genset, mejaKayu, lemariBuku, tanaman, kendaraan, lampuPutar, panelLampu, bingkaiPeringatan, isiRakJaringan,
  kotakBuktiForensik, ranjangPasien, mesinVentilator, tiangAntrian, bangkuTunggu, menaraAntena, kameraCCTV, panelAksesPintu, laptopForensik, pemblokirTulis, flashdiskBukti, tiangCCTV, pena } from "./aset.js";
const suara = new Suara();

const LAYANAN = "listrik";            // Genset & Catu Daya RS Kesdam (contoh)
const SKENARIO = "sabotase_ot";
const TAHAN_MS = 700;                 // server mensyaratkan ≥ 0,5 detik; dasbor memakai 0,6 detik
const $ = (s) => document.querySelector(s);

// ------------------------------------------------------------------ server
const S = { mode: "server", mesin: null, token: null, nama: "", peran: "", tele: null, bawaan: [], tahap: 0, berkas: {}, catatan: [], seqLog: 0, log: [],
  fokus: "ot", tamat: {}, tim: false, tur: false, turTolak: false, turAkhir: false };
const mandiri = () => S.mode === "mandiri";
class GalatServer extends Error { constructor(status, pesan) { super(pesan); this.status = status; } }
async function api(jalur, { metode = "GET", data, mentah = false } = {}) {
  if (mandiri()) {
    try { return await S.mesin.panggil(metode, jalur, data); }
    catch (e) { throw new GalatServer(e.status ?? 500, e.message); }
  }
  const kepala = {};
  if (S.token) kepala.Authorization = `Bearer ${S.token}`;
  if (data !== undefined) kepala["Content-Type"] = "application/json";
  let r;
  try {
    r = await fetch(jalur, { method: metode, headers: kepala, body: data === undefined ? undefined : JSON.stringify(data), cache: "no-store" });
  } catch { throw new GalatServer(0, "Server tidak dapat dihubungi. Pastikan Nusantara Shield masih berjalan."); }
  if (!r.ok) {
    let pesan = `Gagal (${r.status})`;
    try { const j = await r.json(); if (typeof j.detail === "string") pesan = j.detail; } catch { /* bukan JSON */ }
    throw new GalatServer(r.status, pesan);
  }
  return mentah ? r : r.json();
}
/** Panggil loket, kembalikan {ok, status, pesan, data, baris} untuk ditampilkan apa adanya di kotak "Server menjawab". */
async function loket(metode, jalur, data, mentah = false) {
  const baris = `${mandiri() ? "[peragaan] " : ""}${metode} ${jalur}`;
  try {
    const hasil = await api(jalur, { metode, data, mentah });
    return { ok: true, status: 200, data: hasil, baris };
  } catch (e) {
    return { ok: false, status: e.status ?? 0, pesan: e.message, baris };
  }
}
// Dua latihan memakai skenario yang sudah ada di server (app/data_contoh.py). Prioritas di simulator:
// OT dulu karena menyangkut keselamatan pasien; portal punya kontinjensi loket.
const KASUS = {
  ot: { id: "ot", layanan: "listrik", skenario: "sabotase_ot", nama: "Sabotase OT", singkat: "Genset RS Kesdam", prioritas: 1,
    alasan: "keselamatan pasien: genset ruang operasi dan ICU" },
  ddos: { id: "ddos", layanan: "imigrasi", skenario: "ddos", nama: "DDoS", singkat: "Portal RSPAD", prioritas: 2,
    alasan: "layanan daring pasien; ada kontinjensi pendaftaran di loket" },
};
const layanan = (k = S.fokus) => S.tele?.layanan?.find((l) => l.id === KASUS[k].layanan);
const insiden = (k = S.fokus) => layanan(k)?.insiden || null;
const bukti = (k = S.fokus) => S.tele?.forensik?.insiden?.[KASUS[k].layanan]?.bukti || null;
const selesai = (i, k = S.fokus) => !!insiden(k)?.langkah_selesai?.[i];
const kasusAktif = () => Object.keys(KASUS).filter((k) => insiden(k) || S.tamat[k]).sort((a, b) => KASUS[a].prioritas - KASUS[b].prioritas);
async function segarkan() {
  const r = await loket("GET", "/api/telemetri");
  if (r.ok) { S.tele = r.data; gabungPeristiwa(); gambarStatus(); gambarMonitor(); perbaruiTugas(); gambarPeristiwa(); gambarDasbor(); gambarKPI(); pantauTelepon();
    const ks = $("#kartu-status"); if (!ks.hidden) tampilKartu(ZONA.find((z) => z.id === ks.dataset.zona)); }
  return r;
}

// ------------------------------------------------------------------ alur latihan
// Urutan ini mengikuti playbook Sabotase OT di server (7 langkah) ditambah dua perjalanan fisik:
// mengantar LAPSIT ke Dansat dan menyerahkan bukti ke kurir satuan atasan.
const TAHAP = [
  { judul: "Mulai latihan", ket: "Ke konsol latihan di Posko SOC, mulai skenario Sabotase OT.", mengapa: "Latihan dimulai dari alarm, sama seperti insiden sungguhan: posko tidak menunggu perintah untuk mulai menilai.", ke: "konsol" },
  { judul: "Putuskan: tahan isolasi", ket: "Ke meja Pusat Keputusan, TAHAN E sampai bilah penuh. Server menyegel bukti dulu, baru memutus.", mengapa: "Memutus dulu menghapus koneksi aktif dan isi memori penyerang. Bukti disegel dulu (Peraturan BSSN 1/2024 Pasal 18 ayat (6) huruf b).", ke: "pusat" },
  { judul: "Ambil paket bukti", ket: "Ke rak Brankas Bukti di Ruang Server. Paket serah terima diambil ke flashdisk bersegel.", mengapa: "Kasus berat: bukti harus berpindah tangan dengan rantai penguasaan tercatat, bukan disalin bebas.", ke: "brankas" },
  { judul: "Cek fisik genset", ket: "Ke Ruang Genset. Pastikan genset tetap menyala dengan kendali lokal (langkah 5).", mengapa: "Layar bisa salah atau dibohongi. Untuk mesin yang menyangkut nyawa, mata petugas di lokasi kata terakhir (NIST SP 800-82).", ke: "genset" },
  { judul: "Cetak LAPSIT", ket: "Kembali ke Posko SOC, cetak LAPSIT di printer.", mengapa: "LAPSIT disusun dari jejak tercatat, bukan ingatan; isi wajib laporan ke CSIRT diperiksa otomatis.", ke: "printer" },
  { judul: "Lapor ke Dansat", ket: "Antar LAPSIT dan flashdisk bukti ke Ruang Dansat.", mengapa: "Komandan perlu tahu apa yang terjadi, dampaknya, dan siapa yang bertindak; ia menandatangani sebagai pejabat yang mengetahui.", ke: "dansat" },
  { judul: "Serahkan bukti ke kurir", ket: "Ke gerbang timur. Flashdisk bersegel diserahkan ke kurir satuan atasan.", mengapa: "Hanya satuan atasan yang memegang kunci untuk membuka amplop bukti. Posko pun tidak bisa membukanya.", ke: "kurir" },
  { judul: "Pulihkan jalur OT", ket: "Kembali ke Pusat Keputusan. Server mencocokkan ulang sidik jari bukti sebelum mengizinkan.", mengapa: "Memulihkan dari cadangan bisa menghapus jejak penyerang; server mencocokkan ulang sidik jari bukti dulu.", ke: "pusat" },
  { judul: "Evaluasi dan tutup insiden", ket: "Ke papan evaluasi di Posko SOC (langkah 7), lalu insiden ditutup.", mengapa: "Latihan baru selesai setelah pelajarannya ditulis, bukan saat alarm berhenti.", ke: "papan" },
  { judul: "Latihan selesai", ket: "Baca ringkasannya. Tekan Atur ulang latihan untuk mengulang.", ke: null },
];
// Gaya "Penugasan Tim": langkah lapangan didelegasikan, Operator tetap di posko.
const TAHAP_TIM = [TAHAP[0], TAHAP[1],
  { judul: "Tugaskan tim", ket: "Tetap di posko. Tugaskan Petugas Bukti, Teknisi OT, dan Perwira Penghubung lewat panel Tim (tombol angka), lalu tunggu laporan radio.", mengapa: "Satu Operator tidak bisa berada di empat tempat. Keputusan tetap di posko; pekerjaan lapangan dibagi.", ke: null },
  TAHAP[7], TAHAP[8], TAHAP[9]];
const TAHAP_DDOS = [
  { judul: "Mulai latihan", ket: "Ke konsol latihan di Posko SOC, pilih DDoS.", mengapa: "Kasus kedua menguji prioritas: tidak semua insiden sama beratnya.", ke: "konsol" },
  { judul: "Putuskan: tahan isolasi", ket: "Ke meja Pusat Keputusan, TAHAN E. Sampel trafik dan log firewall disegel dulu, baru alamat banjir diblokir.", mengapa: "Aturan yang sama untuk semua kasus: sampel trafik disegel dulu, baru sumber banjir diblokir.", ke: "pusat" },
  { judul: "Mode hemat layanan", ket: "Ke rak jaringan di Ruang Jaringan. Tunda fitur non-inti, utamakan pendaftaran pasien (langkah 3).", mengapa: "Portal tetap hidup untuk layanan inti; mematikan portal sama dengan menyelesaikan serangan untuk penyerang.", ke: "rak" },
  { judul: "Informasikan pengguna", ket: "Ke meja Layanan Informasi di lorong. Umumkan bahwa portal sedang ditangani (langkah 5).", mengapa: "Pengguna yang tahu keadaannya tidak menumpuk keluhan; ada kontinjensi pendaftaran di loket.", ke: "info" },
  { judul: "Normalkan kapasitas", ket: "Kembali ke Pusat Keputusan. Server mencocokkan ulang sidik jari bukti sebelum mengizinkan.", mengapa: "Kapasitas dinormalkan setelah bukti terbukti utuh, bukan sekadar setelah grafik turun.", ke: "pusat" },
  { judul: "Tutup insiden", ket: "Ke papan evaluasi di Posko SOC.", mengapa: "Kasus biasa ditutup dengan laporan dan bukti digital; tidak semua kasus perlu kurir.", ke: "papan" },
  { judul: "Latihan selesai", ket: "Kasus DDoS ditutup.", ke: null },
];
const TAHAP_DDOS_TIM = [TAHAP_DDOS[0], TAHAP_DDOS[1],
  { judul: "Tugaskan tim", ket: "Tugaskan Teknisi Jaringan (mode hemat) dan Perwira Penghubung (informasikan pengguna) dari panel Tim.", mengapa: "Teknisi Jaringan dan Perwira Penghubung bekerja serentak; Anda bebas mengurus kasus lain.", ke: null },
  TAHAP_DDOS[4], TAHAP_DDOS[5], TAHAP_DDOS[6]];
const daftarTahap = (k = S.fokus) => (k === "ddos" ? (S.tim ? TAHAP_DDOS_TIM : TAHAP_DDOS) : (S.tim ? TAHAP_TIM : TAHAP));
function tahapDDOS() {
  if (S.tamat.ddos) return S.tim ? 5 : 6;
  if (!insiden("ddos")) return 0;
  if (!selesai(1, "ddos")) return 1;
  if (S.tim) { if (!(selesai(2, "ddos") && selesai(4, "ddos"))) return 2; return selesai(5, "ddos") ? 4 : 3; }
  if (!selesai(2, "ddos")) return 2;
  if (!selesai(4, "ddos")) return 3;
  return selesai(5, "ddos") ? 5 : 4;
}
function tahapKini(k = S.fokus) {
  if (k === "ddos") return tahapDDOS();
  const ins = insiden("ot");
  const punya = (k) => S.bawaan.some((b) => b.kind === k);
  const selesai = (i) => !!ins?.langkah_selesai?.[i];
  if (S.tim) {
    if (S.tamat.ot) return 5;
    if (!ins) return 0;
    if (!selesai(1)) return 1;
    if (!(S.berkas.kurir && selesai(4) && S.berkas.dansat)) return 2;
    return selesai(5) ? 4 : 3;
  }
  if (S.tamat.ot) return 9;
  if (!ins) return 0;
  if (!selesai(1)) return 1;
  if (!S.berkas.bukti) return 2;
  if (!selesai(4)) return 3;
  if (!S.berkas.lapsit) return 4;
  if (!S.berkas.dansat) return 5;
  if (punya("bukti")) return 6;
  if (!selesai(5)) return 7;
  return 8;
}
function perbaruiTugas() {
  const lain = kasusAktif().find((k) => k !== S.fokus && !S.tamat[k]);
  if ((S.tamat[S.fokus] || !insiden(S.fokus)) && lain && !S.tamat[lain]) S.fokus = lain;   // kasus fokus selesai: pindah ke yang masih berjalan
  S.tahap = tahapKini();
  const D = daftarTahap(), akhir = D.length - 1;
  let t = D[S.tahap];
  gambarAntrean();
  const babak = S.tur ? babakTur() : null;
  $("#tugas-babak").hidden = !babak;
  if (babak) {
    $("#tugas-babak").textContent = babak.label;
    if (babak.tugas) t = babak.tugas;
  }
  if (!babak?.tugas && S.fokus === "ot" && S.tamat.ot && S.berkas.bukti && !S.berkas.diverifikasi && !KONVOI.ditahan && !S.bawaan.some((b) => b.kind === "bukti"))
    t = { judul: "Pantau verifikasi di Satuan Atas", ket: "Insiden posko sudah ditutup. Paket bukti masih dalam perjalanan atau sedang diperiksa di meja forensik Markas Satuan Atas (timur). Ikuti garis hijau, atau pantau lewat CCTV (C).", mengapa: "Pemulihan genset tidak menunggu kurir, karena keselamatan pasien lebih dulu. Pembuktian tetap berjalan: rantai penguasaan baru lengkap setelah Satuan Atas menyatakan sidik jari cocok.", ke: "forensik" };
  $("#tugas-judul").textContent = `${S.tahap < akhir ? `${S.tahap + 1}. ` : ""}${t.judul}`;
  $("#tugas-ket").textContent = t.ket;
  $("#tugas-mengapa").hidden = !t.mengapa;
  $("#tugas-mengapa-isi").textContent = t.mengapa || "";
  catatPoin();
  $("#tugas-daftar").replaceChildren(...D.slice(0, akhir).map((x, i) => {
    const li = document.createElement("li");
    li.textContent = x.judul;
    if (i < S.tahap) li.className = "selesai"; else if (i === S.tahap) li.className = "kini";
    return li;
  }));
  DUNIA.sasaran = t.ke ? BENDA[t.ke] : null;
  if (S.tim) gambarTim();
  if (S.tur && !S.turAkhir && S.tamat.ot && S.tamat.ddos) { S.turAkhir = true; S.setelahTutup = turRingkasan; }
}
// Poin latihan: +10 tiap tahap selesai, +40 tiap kasus ditutup. Hiasan permainan, bukan nilai dari server.
const PANGKAT = [[0, "Prajurit Jaga"], [60, "Operator Terlatih"], [150, "Operator Senior"], [260, "Komandan Jaga"]];
function catatPoin() {
  S.puncak = S.puncak || {}; S.bonus = S.bonus || {}; S.poin = S.poin || 0;
  let naik = false;
  for (const k of Object.keys(KASUS)) {
    if (!insiden(k) && !S.tamat[k]) continue;
    const n = tahapKini(k), lama = S.puncak[k] ?? 0;
    if (n > lama) { S.poin += (n - lama) * 10; S.puncak[k] = n; naik = true; }
    if (S.tamat[k] && !S.bonus[k]) { S.poin += 40; S.bonus[k] = true; naik = true; }
  }
  const lv = PANGKAT.filter(([b]) => S.poin >= b).length, [batas, pk] = PANGKAT[lv - 1], berikut = PANGKAT[lv]?.[0];
  $("#poin").textContent = `LEVEL ${lv} · ${pk}`;
  $("#xp-teks").textContent = berikut ? `XP ${S.poin} / ${berikut}` : `XP ${S.poin} · tertinggi`;
  $("#xp-isi").style.width = `${berikut ? Math.round(((S.poin - batas) / (berikut - batas)) * 100) : 100}%`;
  if (naik) kilatPoin();
}
function kilatPoin() { const e = $("#poin"); e.classList.remove("kilat"); void e.offsetWidth; e.classList.add("kilat"); suara.terima(); }
function gambarAntrean() {
  const a = kasusAktif(), el_ = $("#antrean");
  el_.hidden = a.length < 2 && !S.tur;
  el_.replaceChildren(...a.map((k) => {
    const ins = insiden(k), D = daftarTahap(k), n = tahapKini(k);
    const b = el("button", `kasus${k === S.fokus ? " fokus" : ""}${S.tamat[k] ? " tutup" : ""}`, "");
    b.type = "button"; b.addEventListener("click", () => aturFokus(k));
    b.append(el("span", "prio", `P${KASUS[k].prioritas}`), el("b", null, KASUS[k].singkat),
      el("span", "kecil", S.tamat[k] ? "ditutup" : ins && !selesai(1, k) ? "belum diputus" : `langkah ${Math.min(n + 1, D.length - 1)}/${D.length - 1}`));
    b.title = `Prioritas ${KASUS[k].prioritas}: ${KASUS[k].alasan}`;
    return b;
  }));
}

// ------------------------------------------------------------------ HUD
function gambarStatus() {
  const p = S.tele?.postur?.tingkat || "–";
  const el = $("#status-postur");
  el.textContent = p.toUpperCase(); el.className = `lencana ${p}`;
  $("#status-akun").textContent = `${S.nama} · ${S.peran}`;
  const ket = (k) => { const l = layanan(k), ins = insiden(k); if (!l) return "";
    return `${l.singkat}: ${ins ? (selesai(1, k) ? (k === "ot" ? "jalur OT TERISOLASI, genset menyala" : "banjir DIBLOKIR, portal melayani") : "INSIDEN, belum diputus") : "normal"}`; };
  $("#status-genset").textContent = [ket("ot"), ket("ddos")].filter(Boolean).join(" · ");
  const b = bukti();
  $("#status-bukti").textContent = `${b ? `Bukti ${b.nomor} · SHA-256 ${b.sha256.slice(0, 12)}…` : "Bukti: belum disegel"}${S.berkas?.lapsitTerverifikasi ? " · LAPSIT terverifikasi Satuan Atas" : ""}`;
  DUNIA.alarm = p === "kritis";
}
function gambarBawaan() {
  if (barangBukti) { barangBukti.visible = S.bawaan.some((b) => b.kind === "bukti"); barangLapsit.visible = S.bawaan.some((b) => b.kind === "lapsit"); }
  for (const jenis of ["bukti", "lapsit"]) {
    const slot = $(`#slot-${jenis}`), ada = S.bawaan.some((b) => b.kind === jenis);
    if (ada && !slot.classList.contains("isi")) { slot.classList.add("baru"); setTimeout(() => slot.classList.remove("baru"), 700); }
    slot.classList.toggle("isi", ada);
  }
  $("#bawaan").replaceChildren(...(S.bawaan.length ? S.bawaan.map((b) => el("li", null, b.teks)) : [el("li", null, "Tangan kosong")]));
}
function catat(teks) {
  const pola = POLA_RIWAYAT.find(([re]) => re.test(teks)); if (pola) riwayat(pola[1], teks, { cam: pola[2] });
  S.catatan.unshift(teks);
  $("#catatan").replaceChildren(...S.catatan.slice(0, 12).map((t) => { const li = document.createElement("li"); li.textContent = t; return li; }));
}
function el(tag, kelas, teks) { const e = document.createElement(tag); if (kelas) e.className = kelas; if (teks !== undefined) e.textContent = teks; return e; }
/** Kotak penjelasan: apa yang terjadi, analogi, dan jawaban server apa adanya. Permainan berhenti selama kotak terbuka. */
function jelaskan({ tempat, judul, isi = [], analogi, hasil, unduh, pilihan }) {
  $("#dialog-tempat").textContent = tempat || "";
  $("#dialog-judul").textContent = judul;
  $("#dialog-judul").className = POLA_GAGAL.test(judul) ? "gagal" : "";
  const kotak = $("#dialog-isi"), rinci = $("#dialog-rinci-isi");
  // Ringkas dulu: kalimat pertama tiap paragraf sebagai poin. Teks lengkap, analogi, dan jawaban server di "Detail".
  const ul = el("ul", "butir");
  for (const t of isi) { const li = el("li"); li.append(...sorotTeks(kalimatPertama(t))); ul.append(li); }
  kotak.replaceChildren(ul);
  const hs = [].concat(hasil || []).filter(Boolean), h0 = hs[hs.length - 1];
  if (h0) kotak.append(el("p", `vonis ${h0.ok ? "ok" : "tolak"}`, `${mandiri() ? "Mesin peragaan" : "Server"} ${h0.status}: ${h0.ok ? "DITERIMA" : "DITOLAK"}${h0.ok && h0.ringkas ? ` · ${h0.ringkas}` : ""}`));
  rinci.replaceChildren(...isi.filter((t) => kalimatPertama(t) !== t).map((t) => el("p", null, t)));
  if (analogi) rinci.append(el("p", "analogi", analogi));
  const srv = $("#dialog-server");
  srv.replaceChildren();
  for (const h of [].concat(hasil || [])) {
    srv.append(el("div", null, `Loket: ${h.baris}`));
    const siapa = mandiri() ? "Mesin peragaan menjawab" : "Server menjawab";
    srv.append(el("div", h.ok ? "ok" : "tolak", h.ok ? `${siapa} ${h.status}: diterima${h.ringkas ? ` · ${h.ringkas}` : ""}`
      : `${siapa} ${h.status}: ${h.pesan}`));
  }
  if ([].concat(hasil || []).some((h) => h && h.status === 403)) {
    kotak.append(el("p", null, "Ditolak karena akun ini Pengamat. Pembagian hak tidak diatur oleh tampilan: tombol boleh terlihat, tetapi rute server sendiri yang memeriksa peran setiap permintaan. Masuk sebagai Operator untuk menjalankan latihan."));
  }
  if (mandiri() && srv.childElementCount) {
    srv.append(el("div", "catatan-mode", "Mode Mandiri: jawaban ini dari mesin peragaan di peramban yang meniru aturan server; sidik jari dan HMAC-nya dihitung sungguhan dengan WebCrypto. Jalankan Mode Server untuk jawaban dari server Nusantara Shield."));
  }
  srv.hidden = !srv.childElementCount;
  $("#dialog-rinci").hidden = !rinci.childElementCount && srv.hidden; $("#dialog-rinci").open = false;
  const u = $("#dialog-unduh"); u.replaceChildren();
  if (unduh) {
    const a = el("a", "tombol kecil", unduh.teks);
    a.href = unduh.url; a.download = unduh.nama;
    u.append(a);
  }
  const pl = $("#dialog-pilihan"); pl.replaceChildren();
  for (const [i, x] of (pilihan || []).entries()) {
    const t = el("button", "tombol utama", `${i + 1}. ${x.teks}`); t.type = "button";
    t.addEventListener("click", () => { S.setelahTutup = x.aksi; tutupDialog(); });
    pl.append(t);
  }
  pl.hidden = !pl.childElementCount;
  $("#dialog-tutup").textContent = pl.childElementCount ? "Batal (Esc)" : "Lanjut (Enter)";
  $("#dialog-tutup").className = pl.childElementCount ? "tombol" : "tombol utama";
  S.pilihan = pilihan || null;
  $("#dialog").hidden = false;
  clearTimeout(DEMO.tTutup);
  if (DEMO.aktif) { const cek = () => { if (DEMO.jeda) { DEMO.tTutup = setTimeout(cek, 300); return; } if (!$("#dialog").hidden && DEMO.aktif) tutupDialog(); }; DEMO.tTutup = setTimeout(cek, 4200 / DEMO.k); }
  DUNIA.jeda = true;
  setTimeout(() => (pl.firstChild || $("#dialog-tutup")).focus(), 0);
}
const POLA_GAGAL = /FAILED|DITOLAK|[Dd]itolak|TIDAK COCOK|INVALID|BERBEDA|RUSAK|[Gg]agal|[Tt]erlalu cepat/;
const kalimatPertama = (t) => (t.match(/^.*?[.!?](?=\s+[A-Z0-9"(]|$)/)?.[0] || t);
/** Sorot istilah penting: kata kapital (status, akronim) dan angka bersatuan. Merah untuk gagal, hijau untuk berhasil. */
function sorotTeks(teks) {
  return teks.split(/(\b[A-Z][A-Z0-9-]{2,}(?:\s[A-Z][A-Z0-9-]{2,})*\b|\d+(?:[.,]\d+)?\s?(?:%|°C|detik|menit|MB))/).map((p, i) => {
    if (!(i % 2)) return document.createTextNode(p);
    return el("mark", /FAIL|DITOLAK|INVALID|TIDAK|RUSAK|KRITIS|BERBEDA|MATI/.test(p) ? "gagal" : /VALID|COCOK|UTUH|AMAN|OK\b|DITERIMA/.test(p) ? "ok" : null, p);
  });
}
function tutupDialog() {
  $("#dialog").hidden = true; DUNIA.jeda = false; S.pilihan = null;
  const lanjut = S.setelahTutup; S.setelahTutup = null;
  if (lanjut) { DUNIA.jeda = true; Promise.resolve(lanjut()).finally(() => { if ($("#dialog").hidden) DUNIA.jeda = false; }); }
}

// ------------------------------------------------------------------ aksi di setiap tempat
async function sha256Hex(buf) {
  const h = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const AKSI = {
  async konsol() {
    const belum = Object.keys(KASUS).filter((k) => !insiden(k));
    if (!belum.length) {
      jelaskan({ tempat: "Posko SOC · konsol latihan", judul: "Semua latihan sedang berjalan",
        isi: ["Dua insiden latihan aktif. Pilih kasus di daftar Kasus (tombol Tab) dan lanjutkan tugasnya, atau tekan Atur ulang latihan."] });
      return;
    }
    const pilihan = belum.map((k) => ({ teks: k === "ot" ? "Sabotase OT · genset" : "DDoS · portal pasien", aksi: () => mulaiKasus([k]) }));
    if (belum.length === 2) pilihan.push({ teks: "Serentak: keduanya", aksi: () => mulaiKasus(["ot", "ddos"]) });
    jelaskan({ tempat: "Posko SOC · konsol latihan", judul: belum.length === 2 ? "Pilih latihan" : "Tambah insiden kedua",
      isi: ["Sabotase OT: perintah Modbus asing ke pengendali genset rumah sakit. Bukti fisik wajib segera diantar ke satuan atasan.",
        "DDoS: banjir trafik ke portal layanan pasien. Bukti cukup disimpan di Brankas digital.",
        "Serentak: dua insiden sekaligus. Di sinilah satu Operator mulai kewalahan; coba dengan gaya Penugasan Tim."],
      pilihan });
  },

  async sakelar() {
    const ins = insiden("ot");
    if (!ins) { jelaskan({ tempat: "Ruang Server · sakelar terkelola", judul: "Uplink zona kendali normal", isi: ["Belum ada insiden. Sakelar ini penjaga pintu antara jaringan kantor dan zona kendali (OT)."] }); return; }
    if (selesai(1, "ot")) {
      jelaskan({ tempat: "Ruang Server · sakelar terkelola", judul: "Jalur kantor ke zona kendali sudah diputus",
        isi: ["Server memutus uplink lewat sakelar ini setelah bukti disegel. Di purwarupa, perintahnya masih simulasi webhook; di satuan sungguhan, inilah perangkat yang menerima perintah itu.",
          "Genset tidak dimatikan. Yang diputus jalannya, bukan listriknya."] });
      return;
    }
    // Jalan pintas: cabut jalur OT TANPA bukti. Tombol tetap harus ditahan (token), lalu server yang menolak.
    const t = await loket("POST", "/api/tahan", { layanan_id: LAYANAN, tujuan: "isolasi" });
    if (!t.ok) { jelaskan({ tempat: "Ruang Server · sakelar terkelola", judul: "Ditolak sebelum mulai", isi: ["Server menolak permintaan token tahan."], hasil: t }); return; }
    await new Promise((ok) => setTimeout(ok, TAHAN_MS));
    const r = await loket("POST", "/api/soar/jalankan", { layanan_id: LAYANAN, aksi: "putus_jalur_ot", tahan: t.data.token });
    jelaskan({ tempat: "Ruang Server · sakelar terkelola", judul: r.ok ? "Jalur diputus" : "Cabut langsung DITOLAK server",
      isi: ["Anda mencoba memutus jalur OT langsung di sakelar, melewati pengamanan bukti.",
        "Server menolaknya, lewat jalur mana pun. Bila jalur diputus dulu, koneksi aktif penyerang dan isi memori hilang, dan penyidik tidak punya bahan.",
        "Peraturan BSSN Nomor 1 Tahun 2024 Pasal 18 ayat (6) huruf b mewajibkan bukti insiden dikumpulkan dan dipelihara. Kembali ke Pusat Keputusan."],
      analogi: "Polisi memasang garis polisi dan memotret TKP sebelum barang dipindahkan. Petugas kebersihan yang datang lebih dulu menghapus jejak sepatu pelaku selamanya.",
      hasil: [t, r] });
    catat(r.ok ? "Jalur diputus lewat sakelar." : `Cabut langsung ditolak server (${r.status}).`);
    if (!r.ok) S.turTolak = true;
  },

  async pusatOT(tahanMs) {
    const ins = insiden("ot");
    if (!ins) { jelaskan({ tempat: "Posko SOC · Pusat Keputusan", judul: "Tidak ada insiden aktif", isi: ["Pusat Keputusan menunggu. Mulai latihan di konsol latihan."] }); return; }
    if (!selesai(1, "ot")) {
      // Isolasi: token diminta saat tombol MULAI ditahan (di loopTahan), lalu dieksekusi setelah bilah penuh.
      const r = await loket("POST", "/api/soar/jalankan", { layanan_id: LAYANAN, aksi: "isolasi", tahan: tahanMs.token });
      await new Promise((ok) => setTimeout(ok, 1800));
      await segarkan();
      const b = bukti("ot");
      jelaskan({ tempat: "Posko SOC · Pusat Keputusan", judul: r.ok ? "Bukti disegel, lalu jalur diputus" : "Isolasi ditolak",
        isi: r.ok ? [
          `Anda menahan tombol ${(tahanMs.lama / 1000).toFixed(1).replace(".", ",")} detik. Server lebih dulu menyalin log, lalu lintas Modbus, dan konfigurasi pengendali, menghitung sidik jari SHA-256, dan menyegelnya ke Brankas Bukti${b ? ` sebagai berita acara ${b.nomor}` : ""}.`,
          "Setelah jeda terprogram sekitar 1,2 detik, jalur kantor ke zona kendali diputus dan akses jarak jauh teknisi dicabut. Genset tetap menyala dengan kendali lokal.",
          "Begitu semua tindakan pemutus selesai, LAPSIT siap dicetak di printer posko. Jalurnya manual: Dansat menandatangani, lalu LAPSIT asli ikut kurir ke Kasi Siber bersama paket bukti.", "Tugas berikutnya: ambil paket bukti di Ruang Server."] : ["Server tidak menjalankan isolasi. Baca alasannya di bawah."],
        analogi: "Tombol yang harus ditahan seperti tuas rem darurat kereta: tidak bisa tersentuh tak sengaja, tetapi tetap jauh lebih cepat daripada jendela \"Anda yakin?\".",
        hasil: { ...r, ringkas: r.ok && b ? `bukti ${b.nomor}, SHA-256 ${b.sha256.slice(0, 16)}…` : undefined } });
      if (r.ok) { catat(`Bukti ${b?.nomor || ""} disegel, lalu jalur OT diputus.`); if (S.tur && !insiden("ddos") && !S.tamat.ddos) S.setelahTutup = turBabak3; }
      return;
    }
    // Setelah terisolasi: pemulihan. Server sendiri yang menilai syaratnya (cek fisik, sidik jari bukti).
    if (selesai(5, "ot")) { jelaskan({ tempat: "Posko SOC · Pusat Keputusan", judul: "Jalur OT sudah dipulihkan", isi: ["Tugas berikutnya: evaluasi di papan, lalu insiden ditutup."] }); return; }
    const r = await loket("POST", "/api/soar/jalankan", { layanan_id: LAYANAN, aksi: "pulihkan_jalur_ot" });
    await new Promise((ok) => setTimeout(ok, 1500));
    await segarkan();
    jelaskan({ tempat: "Posko SOC · Pusat Keputusan", judul: r.ok ? "Jalur kendali dipulihkan" : "Pemulihan ditolak server",
      isi: r.ok ? ["Sebelum mengizinkan, server menghitung ulang sidik jari setiap amplop bukti di Brankas. Cocok, jadi jalur kendali boleh dibuka lagi.",
        "Pemulihan sengaja dikunci sampai bukti terbukti utuh, karena memulihkan dari cadangan bisa menghapus jejak penyerang."]
        : ["Pemulihan masih terkunci. Penolakan ini bukan kesalahan: server menjaga urutan doktrin. Selesaikan dulu yang disebut alasannya."],
      analogi: r.ok ? "Seperti membuka kembali TKP setelah tim forensik menyatakan semua barang bukti sudah tercatat dan segelnya utuh." : undefined,
      hasil: r });
    catat(r.ok ? "Jalur OT dipulihkan setelah sidik jari bukti cocok." : `Pemulihan ditolak (${r.status}).`);
  },

  async brankas() {
    const b = bukti("ot");
    if (!b && bukti("ddos")) {
      const d = bukti("ddos");
      jelaskan({ tempat: "Ruang Server · Brankas Bukti", judul: `Bukti DDoS ${d.nomor} tersimpan di Brankas`,
        isi: [`Sampel trafik dan log firewall disegel dengan sidik jari SHA-256 ${d.sha256.slice(0, 16)}… dan tercatat di buku rantai bukti.`,
          "Untuk kasus ini tidak perlu serah terima fisik sekarang: layanan tidak menyangkut keselamatan jiwa. Rantai penguasaan digital cukup; paketnya bisa digabung dalam serah terima per giliran jaga.",
          "Bandingkan dengan Sabotase OT: bukti genset diserahkan segera ke kurir satuan atasan."],
        analogi: "Barang bukti kasus ringan disimpan di gudang bukti dan dikirim berkala; barang bukti kasus berat diantar hari itu juga." });
      return;
    }
    if (!b) { jelaskan({ tempat: "Ruang Server · Brankas Bukti", judul: "Brankas masih kosong", isi: ["Belum ada bukti yang disegel. Bukti baru masuk saat Operator menahan tombol isolasi di Pusat Keputusan."] }); return; }
    if (S.berkas.bukti) { jelaskan({ tempat: "Ruang Server · Brankas Bukti", judul: "Paket sudah diambil", isi: [`Flashdisk bersegel ${b.nomor} sudah Anda bawa.`] }); return; }
    const r = await loket("POST", `/api/bukti/${encodeURIComponent(b.nomor)}/serahkan`, undefined, true);
    let sidik = "", unduh;
    if (r.ok) {
      const blob = await r.data.blob();
      sidik = await sha256Hex(await blob.arrayBuffer());
      S.berkas.bukti = { nomor: b.nomor, nomorSegel: `SG-${b.nomor.slice(-3)}-${sidik.slice(0, 4).toUpperCase()}`, sidik, blob, url: URL.createObjectURL(blob), nama: mandiri() ? `PAKET-PERAGAAN-${b.nomor}.txt` : `BUKTI-${b.nomor}.zip` };
      rantai("Brankas Bukti", `paket ${b.nomor} dikeluarkan, SHA-256 ${sidik.slice(0, 12)}…, disegel kantong ${S.berkas.bukti.nomorSegel}`, { tahap: "Bukti keluar brankas", dari: "Brankas Bukti", ke: S.tim ? "Petugas Bukti" : "Operator", cam: "CAM-02" });
      await animasiBrankas(pemain);
      S.bawaan.push({ kind: "bukti", teks: `Flashdisk bersegel ${b.nomor} (paket ${sidik.slice(0, 10)}…)` });
      gambarBawaan();
      unduh = { teks: mandiri() ? "Unduh paket peragaan (txt)" : "Unduh paket (zip)", url: S.berkas.bukti.url, nama: S.berkas.bukti.nama };
      catat(`Paket bukti ${b.nomor} diambil; SHA-256 paket ${sidik.slice(0, 12)}…`);
    }
    jelaskan({ tempat: "Ruang Server · Brankas Bukti", judul: r.ok ? "Paket serah terima diambil" : "Penyerahan ditolak",
      isi: r.ok ? [
        ...(mandiri() ? [`Mesin peragaan memeriksa ulang SHA-256 setiap berkas bukti ${b.nomor}, lalu membuat paket teks berisi MANIFEST dan berkasnya. Di server sungguhan, isinya amplop terenkripsi ke kunci satuan atasan, MANIFEST, berita acara, dan LAPSIT PDF.`]
          : [`Server memeriksa ulang keutuhan bukti ${b.nomor}, lalu membuat paket: amplop terenkripsi, MANIFEST, berita acara, dan LAPSIT terkini.`,
            "Isi asli tidak ikut, dan server posko pun tidak bisa membuka amplopnya: kuncinya hanya dipegang satuan atasan. Penyerahan ini tercatat di log audit."]),
        `Sidik jari paket yang Anda bawa: ${sidik}`] : ["Server menolak menyerahkan paket. Bila bukti tidak utuh, penyerahan sengaja dihentikan."],
      analogi: "Kantong barang bukti bersegel: petugas TKP boleh membawa dan menyerahkannya, tetapi hanya laboratorium forensik yang boleh membuka.",
      hasil: r, unduh });
  },

  async genset() {
    const ins = insiden("ot");
    if (!ins) { jelaskan({ tempat: "Ruang Genset (OT)", judul: "Genset menyala normal", isi: ["Genset menghidupi ruang operasi, ICU, dan lemari obat. Ia tidak boleh dimatikan untuk menghentikan peretas."] }); return; }
    if (!selesai(1, "ot")) {
      jelaskan({ tempat: "Ruang Genset (OT)", judul: "Jangan matikan genset", isi: ["Jalur penyerang belum diputus. Mematikan genset sama dengan memadamkan rumah sakit sendiri.",
        "Kembali ke Pusat Keputusan: yang diputus jalur kantor ke zona kendali, bukan listriknya."] });
      return;
    }
    if (selesai(4, "ot")) { jelaskan({ tempat: "Ruang Genset (OT)", judul: "Cek fisik sudah tercatat", isi: ["Genset berjalan normal dengan kendali lokal."] }); return; }
    const r = await loket("POST", "/api/playbook/langkah", { layanan_id: LAYANAN, indeks: 4, selesai: true });
    await segarkan();
    jelaskan({ tempat: "Ruang Genset (OT)", judul: r.ok ? "Cek fisik: genset menyala, kendali lokal" : "Cek fisik tidak tercatat",
      isi: r.ok ? ["Anda memastikan langsung di lokasi: genset dan catu daya ruang operasi berjalan normal, dan pengendalinya kini hanya menerima perintah lokal.",
        "Langkah 5 playbook dicentang atas nama Anda dan masuk log audit. Tanpa langkah ini, server tidak akan mengizinkan pemulihan."] : [],
      analogi: "Layar bisa saja salah atau dibohongi. Untuk mesin yang menyangkut nyawa, mata petugas di ruang mesin tetap kata terakhir.",
      hasil: r });
    if (r.ok) catat("Cek fisik genset tercatat (langkah 5).");
  },

  async printer() {
    if (S.berkas.lapsit) { jelaskan({ tempat: "Posko SOC · printer", judul: "LAPSIT sudah dicetak", isi: ["Bawa ke Ruang Dansat."] }); return; }
    const r = await loket("POST", "/api/lapsit", undefined, true);
    let unduh, nama = "LAPSIT.pdf";
    if (r.ok) {
      const cd = r.data.headers.get("Content-Disposition") || "";
      nama = /filename="([^"]+)"/.exec(cd)?.[1] || nama;
      const blob = await r.data.blob();
      S.berkas.lapsit = { url: URL.createObjectURL(blob), nama };
      await animasiPrinter(pemain);
      S.bawaan.push({ kind: "lapsit", teks: `Map LAPSIT (${nama.replace(/\.(pdf|txt)$/, "")})` });
      gambarBawaan();
      unduh = { teks: mandiri() ? "Buka LAPSIT peragaan (txt)" : "Buka LAPSIT (PDF)", url: S.berkas.lapsit.url, nama };
      catat("LAPSIT dicetak.");
    }
    jelaskan({ tempat: "Posko SOC · printer", judul: r.ok ? "LAPSIT dicetak" : "LAPSIT gagal dicetak",
      isi: r.ok ? [...(mandiri() ? ["Mode Mandiri mencetak ringkasan LAPSIT berbentuk teks. LAPSIT resmi berbentuk PDF dibuat server Nusantara Shield."] : []), "LAPSIT disusun dari jejak yang tercatat: kronologi bercap waktu, tindakan dan pelakunya, nomor dan sidik jari bukti, serta integritas log audit.",
        "Bagian 6, Pelaporan ke CSIRT, memeriksa isi wajib laporan menurut Peraturan BSSN 1/2024 Pasal 15 dan menghitung sisa tenggat 1 × 24 jam. LAPSIT tidak mengirim apa pun sendiri."] : [],
      analogi: "Laporan piket yang ditulis dari buku mutasi, bukan dari ingatan petugas yang sedang lelah.",
      hasil: r, unduh });
  },

  async dansat() {
    const punya = (k) => S.bawaan.some((b) => b.kind === k);
    if (!insiden("ot") && !S.berkas.dansat) { jelaskan({ tempat: "Ruang Dansat", judul: "Dansat: \"Laporkan bila ada insiden.\"", isi: ["Belum ada yang perlu dilaporkan."] }); return; }
    if (S.berkas.dansat) {
      jelaskan({ tempat: "Ruang Dansat", judul: "Dansat: \"Sudah saya terima.\"", isi: [punya("bukti") ? "\"Bukti segera serahkan ke kurir satuan atasan di gerbang timur.\"" : "\"Lanjutkan pemulihan sesuai playbook.\""] });
      return;
    }
    if (!punya("lapsit")) {
      jelaskan({ tempat: "Ruang Dansat", judul: "Dansat: \"Mana laporannya?\"", isi: ["Dansat butuh LAPSIT tercetak untuk ditandatangani. Cetak dulu di printer Posko SOC."] });
      return;
    }
    S.berkas.dansat = true;
    await animasiDansatLapsit(pemain);
    S.bawaan = S.bawaan.filter((b) => b.kind !== "lapsit");
    gambarBawaan(); perbaruiTugas();
    catat("LAPSIT diserahkan ke Dansat dan ditandatangani.");
    jelaskan({ tempat: "Ruang Dansat", judul: "Dansat menandatangani LAPSIT",
      isi: ["Dansat membaca ringkasan eksekutif dan dampak operasional, lalu menandatangani blok Pengesahan sebagai pejabat yang mengetahui.",
        punya("bukti") ? "Dansat: \"Flashdisk bukti itu jangan dibuka di sini. Serahkan ke kurir satuan atasan di gerbang timur. Kasi Siber teruskan laporan ke CSIRT paling lambat 1 × 24 jam.\""
          : "Dansat: \"Mana bukti fisiknya? Ambil paket di Brankas Bukti, lalu serahkan ke kurir satuan atasan.\"",
        "Catatan jujur: tanda tangan ini diperagakan di simulator. Di purwarupa, LAPSIT menyediakan blok tanda tangan, tetapi pengiriman berjenjang ke pusat masih manual."],
      analogi: "Seperti laporan piket kepada komandan: komandan tidak perlu paham isi log, tetapi harus tahu apa yang terjadi, apa dampaknya, dan siapa yang bertindak." });
  },

  async kurir() {
    const b = S.bawaan.find((x) => x.kind === "bukti");
    if (!b) {
      jelaskan({ tempat: "Gerbang timur · kurir satuan atasan", judul: "Kurir: \"Saya menunggu paket bukti.\"",
        isi: [S.berkas.kurir ? "Paket sudah diserahkan. Kembali ke Pusat Keputusan." : "Ambil paket di Brankas Bukti (Ruang Server), lapor ke Dansat, lalu bawa ke sini."] });
      return;
    }
    S.berkas.kurir = true;
    S.bawaan = S.bawaan.filter((x) => x.kind !== "bukti");
    gambarBawaan(); perbaruiTugas(); rantai("Kurir satuan atasan", `menerima paket dari Operator di gerbang timur, segel ${S.berkas.bukti.nomorSegel}`, { tahap: "Serah ke kurir", dari: "Operator", ke: "Kurir Barang Bukti", cam: "CAM-05" }); if (kotakBuktiKurir) kotakBuktiKurir.visible = true; S.setelahTutup = kurirKeDansat;
    catat(`Paket bukti ${S.berkas.bukti.nomor} diserahkan ke kurir satuan atasan.`);
    jelaskan({ tempat: "Gerbang timur · kurir satuan atasan", judul: "Bukti berpindah tangan, tercatat",
      isi: [`Kurir menerima flashdisk bersegel ${S.berkas.bukti.nomor} dan mencatat sidik jari paketnya: ${S.berkas.bukti.sidik}.`,
        "Di satuan atasan, petugas menjalankan python3 tools/brankas.py periksa pada paket ini tanpa kunci apa pun: amplop, MANIFEST, dan berita acara harus cocok. Hanya satuan atasan yang memegang kunci privat untuk membukanya.",
        "Bersama paket, posko juga bisa menyerahkan Berkas Saksi (rantai titik periksa log audit), supaya log yang digulung mundur di posko ketahuan. Langkah di satuan atasan ini diperagakan; alatnya ada di repositori."],
      analogi: "Rantai penguasaan bukti: setiap perpindahan tangan dicatat siapa, kapan, dan sidik jarinya, persis seperti buku serah terima barang bukti polisi." });
    catat("Opsional: ikuti konvoi ke Markas Satuan Atas (timur) dan verifikasi paket sebagai Kasi Siber Satuan Atas.");
  },

  async papanOT() {
    const ins = insiden("ot");
    if (!ins) {
      jelaskan({ tempat: "Posko SOC · papan evaluasi", judul: "Belum ada yang dievaluasi", isi: ["Papan evaluasi dipakai setelah insiden: akar masalah, perbaikan, dan pembaruan playbook."] });
      return;
    }
    if (!selesai(5, "ot")) {
      jelaskan({ tempat: "Posko SOC · papan evaluasi", judul: "Terlalu cepat", isi: ["Evaluasi dilakukan setelah jalur kendali dipulihkan di Pusat Keputusan."] });
      return;
    }
    const r1 = selesai(6, "ot") ? { ok: true, status: 200, baris: "POST /api/playbook/langkah (sudah)" }
      : await loket("POST", "/api/playbook/langkah", { layanan_id: LAYANAN, indeks: 6, selesai: true });
    const mttc = S.tele?.kpi?.mttc_rata;
    const r2 = r1.ok ? await loket("POST", "/api/pulihkan", { layanan_id: LAYANAN }) : null;
    await segarkan();
    if (r2?.ok) { S.tamat.ot = true; perbaruiTugas(); catat("Insiden ditutup; latihan selesai."); }
    jelaskan({ tempat: "Posko SOC · papan evaluasi", judul: r2?.ok ? "Insiden ditutup. Latihan selesai." : "Insiden belum bisa ditutup",
      isi: r2?.ok ? [
        "Langkah 7 (Evaluasi): perketat pemisahan zona kendali sesuai NIST SP 800-82, dan perbarui playbook. Setelah semua langkah beres, server menutup insiden dan memulihkan layanan dari cadangan teruji.",
        `${S.tim ? "Yang baru dijalankan: alarm, tahan isolasi (bukti disegel dulu), lalu tiga tugas lapangan berjalan serentak lewat tim (paket bukti ke kurir, cek fisik genset, LAPSIT ke Dansat), pulihkan setelah sidik jari cocok, evaluasi. Penugasan tim ini peragaan: server mencatat semuanya atas akun Anda." : "Yang baru Anda jalankan, berurutan: alarm, tahan isolasi (bukti disegel dulu), ambil paket bukti, cek fisik genset, cetak LAPSIT, lapor Dansat, serahkan bukti ke kurir, pulihkan setelah sidik jari cocok, evaluasi."}${mttc ? ` MTTC rata-rata posko: ${mttc} detik.` : ""}`,
        mandiri() ? "Ketik verifikasi-audit di Layar SOC (M) untuk memeriksa rantai HMAC atas semua langkah Anda. Di Mode Server, jejak yang sama tampil di Audit & LAPSIT dasbor." : "Buka dasbor untuk melihat jejak yang sama di Audit & LAPSIT. Setiap langkah Anda tercatat di log audit berantai HMAC."] : ["Baca alasan server di bawah."],
      analogi: r2?.ok ? "After-Action Review: latihan baru selesai setelah pelajarannya ditulis, bukan saat alarm berhenti." : undefined,
      hasil: [r1, r2].filter(Boolean) });
  },
};

AKSI.pusat = (t) => (S.fokus === "ddos" ? aksiDDOS.pusat(t) : AKSI.pusatOT(t));
AKSI.papan = () => (S.fokus === "ddos" ? aksiDDOS.papan() : AKSI.papanOT());
AKSI.rak = () => aksiDDOS.rak();
AKSI.info = () => (RS.telp.dering ? angkatTelepon() : aksiDDOS.info());
AKSI.markas = () => verifikasiMarkas();
AKSI.videowall = () => bukaCCTV(0);
AKSI.forensik = () => jelaskan({ tempat: "Markas Satuan Atas · meja forensik", judul: "Meja forensik: pemblokir tulis",
  isi: [FORENSIK.hasil ? `Analis Forensik sudah memverifikasi paket: ${FORENSIK.hasil.cocok ? "VALID, LAPSIT terverifikasi" : "INVALID, bukti ditolak"}.` : FORENSIK.jalan ? "Analis Forensik sedang bekerja. Terminalnya tampil di panel kanan." : S.berkas.diMarkas ? "Paket sudah di meja Kasi Siber." : "Paket bukti belum tiba. Anda tetap bisa berlatih dengan paket latihan.",
    "Pilih: tonton Analis Forensik (terpandu), praktik sendiri dengan pemblokir tulis dan terminal, atau jalankan playbook 6 langkah di meja verifikasi."],
  pilihan: [
    { teks: "Tonton Analis Forensik (terpandu)", aksi: () => { if (FORENSIK.jalan || FORENSIK.hasil) $("#forensik-dok").hidden = false; else if (S.berkas.diMarkas) forensikNPC(); else jelaskan({ tempat: "Meja forensik", judul: "Paket belum tiba", isi: ["Analis Forensik mulai bekerja otomatis begitu Kasi Siber menerima koper dari kurir."] }); } },
    { teks: "Praktik sendiri: pemblokir tulis dan terminal", aksi: () => bukaPraktik() },
    { teks: "Playbook 6 langkah (tekan Enter)", aksi: () => verifikasiMarkas() }] });
const LAYANAN_DDOS = KASUS.ddos.layanan;
const aksiDDOS = {
  async pusat(tahanMs) {
    const ins = insiden("ddos");
    if (!ins) { jelaskan({ tempat: "Posko SOC · Pusat Keputusan", judul: "Tidak ada insiden DDoS", isi: ["Mulai latihan DDoS di konsol latihan."] }); return; }
    if (!selesai(1, "ddos")) {
      const r = await loket("POST", "/api/soar/jalankan", { layanan_id: LAYANAN_DDOS, aksi: "isolasi", tahan: tahanMs.token });
      await new Promise((ok) => setTimeout(ok, 1800));
      await segarkan();
      const b = bukti("ddos");
      jelaskan({ tempat: "Posko SOC · Pusat Keputusan", judul: r.ok ? "Bukti disegel, lalu alamat banjir diblokir" : "Isolasi ditolak",
        isi: r.ok ? [
          `Server lebih dulu merekam sampel trafik, log firewall, dan ringkasan aliran, menghitung sidik jari SHA-256, dan menyegelnya sebagai ${b?.nomor || "berita acara"}.`,
          "Setelah jeda terprogram sekitar 1,2 detik, sumber banjir diblokir dan penyaring trafik aktif. Portal tidak dimatikan; yang dihentikan banjirnya.",
          "LAPSIT terbit otomatis. Bukti DDoS cukup disimpan di Brankas digital; tidak perlu diantar ke kurir sekarang.",
          S.tim ? "Tugaskan Teknisi Jaringan (mode hemat) dan Perwira Penghubung (informasikan pengguna) dari panel Tim." : "Berikutnya: mode hemat di rak jaringan, lalu informasikan pengguna di meja Layanan Informasi."]
          : ["Server tidak menjalankan isolasi. Baca alasannya di bawah."],
        analogi: "Seperti jalan tol yang dibanjiri kendaraan palsu: catat pelat nomornya dulu, baru tutup gerbang masuk mereka. Gerbang untuk warga tetap buka.",
        hasil: { ...r, ringkas: r.ok && b ? `bukti ${b.nomor}, SHA-256 ${b.sha256.slice(0, 16)}…` : undefined } });
      if (r.ok) catat(`Bukti DDoS ${b?.nomor || ""} disegel, lalu alamat banjir diblokir.`);
      return;
    }
    if (selesai(5, "ddos")) { jelaskan({ tempat: "Posko SOC · Pusat Keputusan", judul: "Kapasitas sudah normal", isi: ["Tutup insiden di papan evaluasi."] }); return; }
    const r = await loket("POST", "/api/soar/jalankan", { layanan_id: LAYANAN_DDOS, aksi: "pulihkan" });
    await segarkan();
    jelaskan({ tempat: "Posko SOC · Pusat Keputusan", judul: r.ok ? "Kapasitas portal dinormalkan" : "Pemulihan ditolak server",
      isi: r.ok ? ["Server mencocokkan ulang sidik jari bukti DDoS di Brankas, lalu mengizinkan kapasitas normal.", "Tutup insiden di papan evaluasi."]
        : ["Pemulihan masih terkunci. Selesaikan dulu yang disebut alasannya: biasanya mode hemat atau informasi pengguna belum dicatat."],
      hasil: r });
    catat(r.ok ? "Kapasitas portal dinormalkan setelah bukti cocok." : `Pemulihan DDoS ditolak (${r.status}).`);
  },
  async rak() {
    const ins = insiden("ddos");
    if (!ins) { jelaskan({ tempat: "Ruang Jaringan · rak jaringan", judul: "Trafik normal", isi: ["Rak ini memuat firewall, penyaring trafik, dan server portal pasien."] }); return; }
    if (!selesai(1, "ddos")) {
      jelaskan({ tempat: "Ruang Jaringan · rak jaringan", judul: "Jangan cabut kabel portal", isi: ["Bukti trafik belum disegel dan banjir belum diblokir. Mencabut portal sama dengan menyelesaikan serangan untuk penyerang.",
        "Kembali ke Pusat Keputusan dan tahan isolasi."] });
      return;
    }
    if (selesai(2, "ddos")) { jelaskan({ tempat: "Ruang Jaringan · rak jaringan", judul: "Mode hemat sudah aktif", isi: ["Fitur non-inti ditunda; pendaftaran pasien diutamakan."] }); return; }
    const r = await loket("POST", "/api/soar/jalankan", { layanan_id: LAYANAN_DDOS, aksi: "mode_hemat" });
    await segarkan();
    jelaskan({ tempat: "Ruang Jaringan · rak jaringan", judul: r.ok ? "Mode hemat aktif" : "Mode hemat ditolak",
      isi: r.ok ? ["Fitur non-inti portal ditunda (simulasi). Kapasitas yang tersisa dipakai untuk pendaftaran dan jadwal kontrol pasien.", "Langkah 3 playbook tercatat atas nama Anda."] : [],
      analogi: "Saat listrik terbatas, lampu taman dimatikan dulu supaya ruang operasi tetap terang.", hasil: r });
    if (r.ok) catat("Mode hemat portal aktif (langkah 3).");
  },
  async info() {
    const ins = insiden("ddos");
    if (!ins) { jelaskan({ tempat: "Lorong · Layanan Informasi", judul: "Tidak ada pengumuman", isi: ["Meja ini dipakai untuk mengabari pengguna saat layanan terganggu."] }); return; }
    if (selesai(4, "ddos")) { jelaskan({ tempat: "Lorong · Layanan Informasi", judul: "Pengguna sudah diinformasikan", isi: ["Pengumuman sudah terpasang."] }); return; }
    const r = await loket("POST", "/api/playbook/langkah", { layanan_id: LAYANAN_DDOS, indeks: 4, selesai: true });
    await segarkan();
    jelaskan({ tempat: "Lorong · Layanan Informasi", judul: r.ok ? "Pengguna diinformasikan" : "Langkah tidak tercatat",
      isi: r.ok ? ["Pengumuman dipasang (diperagakan): portal sedang ditangani, pendaftaran bisa dilayani di loket RSPAD.", "Langkah 5 playbook tercatat. Komunikasi tetap dikerjakan manusia, bukan mesin."] : [],
      analogi: "Pengumuman di stasiun saat kereta terlambat: penumpang tetap tenang karena tahu apa yang terjadi dan apa pilihannya.", hasil: r });
    if (r.ok) catat("Pengguna portal diinformasikan (langkah 5).");
  },
  async papan() {
    const ins = insiden("ddos");
    if (!ins) { jelaskan({ tempat: "Posko SOC · papan evaluasi", judul: "Belum ada yang dievaluasi", isi: ["Papan evaluasi dipakai setelah insiden."] }); return; }
    if (!selesai(5, "ddos")) { jelaskan({ tempat: "Posko SOC · papan evaluasi", judul: "Terlalu cepat", isi: ["Normalkan kapasitas dulu di Pusat Keputusan."] }); return; }
    const r = await loket("POST", "/api/pulihkan", { layanan_id: LAYANAN_DDOS });
    await segarkan();
    if (r.ok) { S.tamat.ddos = true; perbaruiTugas(); catat("Insiden DDoS ditutup."); }
    jelaskan({ tempat: "Posko SOC · papan evaluasi", judul: r.ok ? "Insiden DDoS ditutup" : "Insiden belum bisa ditutup",
      isi: r.ok ? ["Yang dijalankan: alarm, tahan isolasi (bukti trafik disegel dulu, lalu banjir diblokir), mode hemat, informasikan pengguna, normalkan kapasitas setelah sidik jari cocok.",
        "Tidak ada kurir: bukti DDoS tersimpan di Brankas digital. Itulah beda kasus berat dan kasus biasa."] : [],
      analogi: r.ok ? "Kasus biasa ditutup dengan laporan; tidak semua kasus perlu mobil dinas ke markas atasan." : undefined, hasil: r });
  },
};

// ------------------------------------------------------------------ Tur Penilai (5–10 menit, berpemandu)
function babakTur() {
  if (S.turAkhir) return { label: "Tur selesai" };
  if (!S.turTolak && !selesai(1, "ot")) return { label: "Babak 1 dari 3 · Coba jalan pintas",
    tugas: { judul: "Cabut jalur OT langsung", ket: "Ke panel sakelar di Ruang Server. Coba putus jalur OT tanpa mengamankan bukti, dan lihat siapa yang menolak.", mengapa: "Dorongan pertama petugas adalah mencabut kabel. Lihat sendiri bahwa server menolaknya lewat jalur mana pun.", ke: "sakelar" } };
  if (!selesai(1, "ot")) return { label: "Babak 2 dari 3 · Bukti dulu, baru putus",
    tugas: { judul: "Tahan isolasi", ket: "Ke Pusat Keputusan, TAHAN E sampai bilah penuh. Server menyegel bukti dulu, baru memutus.", mengapa: "Satu tahanan tombol: server menyegel bukti, menunggu jeda terprogram, lalu memutus. Cepat, tetapi tidak gegabah.", ke: "pusat" } };
  return { label: "Babak 3 dari 3 · Dua insiden, satu Operator" };
}
async function mulaiTur() {
  const r = await loket("POST", "/api/simulasi", { layanan_id: KASUS.ot.layanan, skenario: KASUS.ot.skenario });
  S.fokus = "ot"; await segarkan();
  if (r.ok) catat("Tur Penilai: insiden genset dimulai.");
}
async function turBabak3() {
  await mulaiKasus(["ddos"]);
  S.fokus = "ddos"; perbaruiTugas();
  jelaskan({ tempat: "Tur Penilai · Babak 3", judul: "Insiden kedua masuk saat genset belum beres",
    isi: ["Genset sudah aman: bukti disegel dan jalurnya diputus. Tetapi masih ada tiga pekerjaan lapangan di sana: paket bukti ke kurir, cek fisik genset, LAPSIT ke Dansat.",
      "Sekarang portal pasien dibanjiri trafik. Kalau Anda berlari ke semua tempat sendirian, dua kasus ini saling menunggu.",
      "Bagi tugas: tekan angka di panel Tim untuk menugaskan anggota ke pekerjaan lapangan. Keputusan yang memutus dan memulihkan tetap di tangan Anda di Pusat Keputusan. Tab memindah fokus kasus.",
      "Catatan jujur: penugasan tim ini peragaan. Server mencatat semua tindakan atas akun Anda; peran tim masih peta jalan Nusantara Shield."],
    analogi: "Komandan regu tidak ikut mengangkat setiap tandu. Ia memastikan setiap tandu terangkat." });
}
function turRingkasan() {
  jelaskan({ tempat: "Tur Penilai · selesai", judul: "Yang baru Anda lihat",
    isi: ["Sungguhan (Mode Server): tolakan 409 saat jalan pintas, token tahan, segel SHA-256 bukti sebelum pemutusan, LAPSIT otomatis, pencocokan ulang sidik jari sebelum pemulihan, dan log audit berantai HMAC. Semua dijawab oleh server Nusantara Shield yang sama dengan dasbor.",
      mandiri() ? "Mode Mandiri: aturan di atas ditiru mesin peragaan di peramban dengan SHA-256 dan HMAC sungguhan. Jalankan Mode Server untuk jawaban server." : "Mode ini tersambung ke server; jejak yang sama ada di Audit & LAPSIT dasbor.",
      "Peragaan: dunia 3D, tokoh, kurir, tanda tangan Dansat, dan penugasan tim. Penugasan tim dan serah terima per giliran jaga ada di peta jalan.",
      "Pelajaran inti: bukti dulu, baru putus. Kasus berat diantar segera; kasus biasa cukup rantai penguasaan digital. Satu Operator memutuskan, tim mengerjakan lapangan."],
    analogi: "Simulator penerbangan untuk posko siber: kokpitnya tiruan, aturan instrumennya sama dengan pesawat sungguhan." });
}

async function mulaiKasus(daftar) {
  const hasil = [];
  for (const k of daftar) hasil.push(await loket("POST", "/api/simulasi", { layanan_id: KASUS[k].layanan, skenario: KASUS[k].skenario }));
  for (const k of daftar) delete S.tamat[k];
  const berhasil = daftar.filter((_, i) => hasil[i].ok);
  if (berhasil.length) S.fokus = berhasil.sort((a, b) => KASUS[a].prioritas - KASUS[b].prioritas)[0];
  await segarkan();
  const teks = { ot: "Genset RS Kesdam: perintah tulis Modbus asing ke pengendali genset. Postur KRITIS.",
    ddos: "Portal RSPAD: banjir trafik dari 198.51.100.23 membuat portal pasien lambat." };
  jelaskan({ tempat: "Posko SOC · konsol latihan", judul: berhasil.length === 2 ? "Dua insiden sekaligus" : berhasil.length ? `Alarm: ${KASUS[berhasil[0]].nama}` : "Latihan tidak bisa dimulai",
    isi: [...berhasil.map((k) => teks[k]),
      ...(berhasil.length ? ["Godaan pertama adalah langsung mencabut kabel. Doktrin Nusantara Shield: bukti dulu, baru putus. Pergi ke meja Pusat Keputusan."] : []),
      ...(berhasil.length === 2 ? ["Antrean kasus di kiri atas mengurutkan prioritas: genset dulu karena menyangkut keselamatan pasien. Tab memindah fokus. Pusat Keputusan selalu bertindak atas kasus yang sedang difokus."] : []),
      ...(berhasil.includes("ot") ? ["Kalau penasaran, mampir dulu ke panel sakelar di Ruang Server dan coba cabut jalur OT langsung. Lihat siapa yang menolak."] : [])],
    analogi: berhasil.length ? "Seperti alarm kebakaran di dua gedung: petugas terlatih mengikuti protap dan membagi tugas, bukan berlari ke dua arah sekaligus." : undefined,
    hasil });
  for (const k of berhasil) catat(`Latihan ${KASUS[k].nama} dimulai (${KASUS[k].singkat}).`);
}
function aturFokus(k) {
  if (!KASUS[k] || S.fokus === k) return;
  S.fokus = k; suara.bip(); perbaruiTugas(); gambarStatus(); gambarMonitor();
}
function gilirFokus() {
  const a = kasusAktif(); if (a.length < 2) return;
  aturFokus(a[(a.indexOf(S.fokus) + 1) % a.length]);
}

// ------------------------------------------------------------------ dunia 3D
const DUNIA = { jeda: true, alarm: false, sasaran: null };
const BENDA = {};          // id → {pos: Vector3, label, tahan?}
const DINDING = [];        // kotak tabrakan {x1,z1,x2,z2}
const PENGHALANG = [];     // mesh dinding: kamera tidak boleh menembusnya
const sorot = new THREE.Raycaster();
let renderer, scene, kamera, pemain, cincin, sinar, monitorTex, monitorCtx, lampuAlarm, kipas;
let ledRak, ledWaktu = 0, titikJalur, panelGensetCtx, panelGensetTex, barangBukti, barangLapsit;
let layarTrafik = null, layarGrafik, papanEvaluasiCtx, papanEvaluasiTex, gensetObj, cincinDekat, tandaKlik, jalurKlik = null;
const NPC = [];
const RAK_PINTU = [];
const DEKOR = {};
let truk = null, kurirNPC = null, layarMarkasCtx = null, layarMarkasTex = null;
let kasiSiberNPC = null, kotakBuktiKurir = null, kotakBuktiMeja = null;
const ASET_JARINGAN = {};
let dansatNPC = null;
const KONVOI = { aktif: false, t0: 0, pos: [{ x: 33.5, nama: "Pos Jaga" }], dicek: new Set(), pengawal: [] };       // rak berpintu ayun di Ruang Jaringan: terbuka saat didekati
let bahanPortJaringan = null;
const warnaLed = new THREE.Color();
// Denah ruang untuk garis penuntun: pintu (x, z) dan arah masuk (+1 = ke z besar).
const RUANG = [
  { id: "posko", x1: -22, x2: -6, z1: -15, z2: -3, pintu: [-14, -3], masuk: -1 },
  { id: "server", x1: 6, x2: 18, z1: -13, z2: -3, pintu: [12, -3], masuk: -1 },
  { id: "genset", x1: 6, x2: 18, z1: 3, z2: 13, pintu: [12, 3], masuk: 1 },
  { id: "dansat", x1: -18, x2: -6, z1: 3, z2: 13, pintu: [-12, 3], masuk: 1 },
  { id: "jaringan", x1: -5.7, x2: 5.7, z1: -12, z2: -3, pintu: [0, -3], masuk: -1 },
  { id: "rs", x1: -5.7, x2: 5.7, z1: 3, z2: 13, pintu: [3.6, 3], masuk: 1 },
];
const ruangDari = (x, z) => RUANG.find((r) => x > r.x1 && x < r.x2 && z > r.z1 && z < r.z2) || null;
const kam = { yaw: 0, pitch: 0.58, jarak: 8.5, yawT: 0, pitchT: 0.58, jarakT: 8.5 };

function warna(c) { return new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, metalness: 0.05 }); }
function bahanDinding(panjang) { const t = teksturDinding(); t.repeat.set(Math.max(1, panjang / 4), 1); return bahan.tekstur(t, { roughness: 0.7 }); }
function kotak(w, h, d, c, x, y, z, tabrak = false) {
  const mat = c === "dinding" ? bahanDinding(Math.max(w, d)) : c instanceof THREE.Material ? c : warna(c);
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; scene.add(m);
  if (tabrak) { DINDING.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2 }); if (h >= 2) PENGHALANG.push(m); }
  return m;
}
/** Tabrakan tanpa jala (untuk properti rakitan). */
function tabrak(x, z, w, d) { DINDING.push({ x1: x - w / 2, x2: x + w / 2, z1: z - d / 2, z2: z + d / 2 }); }
function pasang(obj, x, y, z, putar = 0) { obj.position.set(x, y, z); obj.rotation.y = putar; scene.add(obj); return obj; }
/** Label melayang ringkas: pil kecil selebar teksnya, aksen hijau di kiri. */
function papanNama(teks, x, y, z, ukuran = 1, warnaTeks = "#e6edf7", latar = "rgba(8,14,24,.86)") {
  const c = document.createElement("canvas"), g = c.getContext("2d"), huruf = "700 40px system-ui, sans-serif";
  g.font = huruf; const w = Math.min(1024, Math.ceil(g.measureText(teks).width) + 46); c.width = w; c.height = 64;
  g.font = huruf; g.fillStyle = latar; g.beginPath(); g.roundRect(2, 2, w - 4, 60, 14); g.fill();
  g.fillStyle = "#2aa874"; g.fillRect(2, 12, 6, 40);
  g.fillStyle = warnaTeks; g.textBaseline = "middle"; g.fillText(teks, 22, 34, w - 30);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true, toneMapped: false }));
  const h = 0.44 * ukuran; s.scale.set(h * (w / 64), h, 1); s.position.set(x, y, z); scene.add(s);
  return s;
}
/** Papan nama pintu: pelat datar di dinding atas pintu, menghadap lorong (bagian dari dunia, bukan HUD). */
function papanPintu(teks, x, z, menghadap) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 192;
  const g = c.getContext("2d");
  g.fillStyle = "#0e1a2a"; g.fillRect(0, 0, 1024, 192);
  g.fillStyle = "#2aa874"; g.fillRect(0, 0, 18, 192);
  g.fillStyle = "#e6edf7"; g.font = "700 84px system-ui, sans-serif"; g.textBaseline = "middle"; g.fillText(teks, 52, 100, 940);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.49), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  m.position.set(x, 2.36, z + menghadap * 0.17); m.rotation.y = menghadap > 0 ? 0 : Math.PI; scene.add(m);
  kotak(2.7, 0.56, 0.12, 0x1d2533, x, 2.36, z + menghadap * 0.1);
  return m;
}
/** Ruang persegi dengan pintu 2,4 m di satu sisi. sisiPintu: "utara" (z kecil) atau "selatan" (z besar). */
function ruang(x1, z1, x2, z2, teksLantai, sisiPintu, xPintu) {
  const tinggi = 2.6, tebal = 0.3, lebarPintu = 2.4;
  teksLantai.repeat.set((x2 - x1) / 4, (z2 - z1) / 4);
  const ld = new THREE.Mesh(new THREE.PlaneGeometry(x2 - x1, z2 - z1), bahan.tekstur(teksLantai, { roughness: 0.55 }));
  ld.rotation.x = -Math.PI / 2; ld.position.set((x1 + x2) / 2, 0.01, (z1 + z2) / 2); ld.receiveShadow = true; scene.add(ld);
  kotak(tebal, tinggi, z2 - z1, "dinding", x1, tinggi / 2, (z1 + z2) / 2, true);
  kotak(tebal, tinggi, z2 - z1, "dinding", x2, tinggi / 2, (z1 + z2) / 2, true);
  for (const [zSisi, berpintu] of [[z1, sisiPintu === "utara"], [z2, sisiPintu === "selatan"]]) {
    if (!berpintu) { kotak(x2 - x1, tinggi, tebal, "dinding", (x1 + x2) / 2, tinggi / 2, zSisi, true); continue; }
    const kiri = xPintu - lebarPintu / 2, kanan = xPintu + lebarPintu / 2;
    kotak(kiri - x1, tinggi, tebal, "dinding", (x1 + kiri) / 2, tinggi / 2, zSisi, true);
    kotak(x2 - kanan, tinggi, tebal, "dinding", (kanan + x2) / 2, tinggi / 2, zSisi, true);
    kotak(lebarPintu, 0.5, tebal, "dinding", xPintu, tinggi - 0.25, zSisi);
    // kusen pintu
    for (const xs of [kiri, kanan]) kotak(0.12, tinggi, tebal + 0.08, 0x2a3242, xs, tinggi / 2, zSisi);
  }
  // Tutup puncak dinding: lis gelap agar ruang terbaca dari atas.
  const lis = bahan.standar(0x1c2330);
  for (const [w, d, x, z] of [[x2 - x1 + tebal, tebal + 0.04, (x1 + x2) / 2, z1], [x2 - x1 + tebal, tebal + 0.04, (x1 + x2) / 2, z2], [tebal + 0.04, z2 - z1, x1, (z1 + z2) / 2], [tebal + 0.04, z2 - z1, x2, (z1 + z2) / 2]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), lis); m.position.set(x, tinggi + 0.03, z); scene.add(m);
  }
}
/** Tokoh sederhana dari bentuk dasar: seragam polos tanpa lambang atau atribut satuan. */
/** Tokoh bergaya mainan bata: kepala silinder berpentol, badan trapesium, tangan capit. Tanpa lambang atau atribut satuan. */
function tokoh(baju, celana, topi = 0x24301f, opsi = {}) {
  const g = new THREE.Group();
  const kulit = new THREE.MeshStandardMaterial({ color: 0xf2c94c, roughness: 0.35 }), plastik = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.38, metalness: 0.02 });
  const bagian = {};
  const tubuh = new THREE.Group(); g.add(tubuh); bagian.tubuh = tubuh;
  const tambah = (nama, geo, mat, x, y, z, induk = tubuh) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; induk.add(m); bagian[nama] = m; return m; };
  for (const [nama, x] of [["kakiKiri", -0.13], ["kakiKanan", 0.13]]) {
    const poros = new THREE.Group(); poros.position.set(x, 0.82, 0); g.add(poros); bagian[nama] = poros;
    const k = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.74, 0.3), plastik(celana)); k.position.y = -0.4; k.castShadow = true; poros.add(k);
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.36), plastik(celana)); s.position.set(0, -0.76, 0.03); poros.add(s);
  }
  tambah("pinggul", new THREE.BoxGeometry(0.54, 0.12, 0.3), plastik(celana), 0, 0.86, 0);
  const badan = tambah("badan", new THREE.CylinderGeometry(0.31, 0.4, 0.66, 4, 1), plastik(baju), 0, 1.25, 0);
  badan.rotation.y = Math.PI / 4; badan.scale.set(1, 1, 0.55);
  if (opsi.penjaga) tambah("rompi", new THREE.BoxGeometry(0.5, 0.42, 0.34), plastik(0x3f4a2c), 0, 1.3, 0);
  for (const [nama, x, sisi] of [["lenganKiri", -0.34, -1], ["lenganKanan", 0.34, 1]]) {
    const poros = new THREE.Group(); poros.position.set(x, 1.5, 0); tubuh.add(poros); bagian[nama] = poros;
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.56, 10), plastik(baju)); l.position.set(sisi * 0.04, -0.27, 0); l.rotation.z = sisi * 0.12; l.castShadow = true; poros.add(l);
    const tc = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.03, 8, 14, Math.PI * 1.45), kulit); tc.position.set(sisi * 0.07, -0.6, 0.02); tc.rotation.set(Math.PI / 2, 0, 0.6); poros.add(tc);
  }
  tambah("leher", new THREE.CylinderGeometry(0.08, 0.08, 0.06, 12), kulit, 0, 1.6, 0);
  tambah("kepala", new THREE.CylinderGeometry(0.19, 0.19, 0.32, 20), kulit, 0, 1.8, 0);
  const pentol = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 16), kulit); pentol.position.y = 0.19; bagian.kepala.add(pentol);
  // Wajah sederhana: dua mata dan senyum (kanvas kecil di sisi depan kepala).
  const wajah = new THREE.Mesh(new THREE.PlaneGeometry(0.26, 0.2), new THREE.MeshBasicMaterial({ map: teksturWajah(), transparent: true }));
  wajah.position.set(0, 0, 0.192); bagian.kepala.add(wajah);
  if (opsi.penjaga) {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), plastik(0x4b5a32)); helm.position.y = 0.12; helm.castShadow = true; bagian.kepala.add(helm);
    const tepi = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.03, 18), plastik(0x3c4828)); tepi.position.y = 0.12; bagian.kepala.add(tepi);
    // Senapan bentuk sederhana (hiasan), dipegang menyilang di dada.
    const sn = new THREE.Group(), gelap = plastik(0x22252a);
    const bg = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gelap); m.position.set(x, y, z); sn.add(m); };
    bg(0.06, 0.08, 0.5, 0, 0, 0); bg(0.05, 0.1, 0.22, 0, -0.03, -0.34); bg(0.04, 0.12, 0.05, 0, -0.09, 0.05);
    const laras = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.34, 8), gelap); laras.rotation.x = Math.PI / 2; laras.position.z = 0.42; sn.add(laras);
    sn.position.set(0, 1.28, 0.24); sn.rotation.set(0, 0, 0.9); sn.rotation.order = "ZYX"; sn.rotateY(Math.PI / 2); tubuh.add(sn);
    bagian.lenganKiri.rotation.x = -0.9; bagian.lenganKanan.rotation.x = -0.7;
    g.userData.penjaga = true;
  } else {
    tambah("topi", new THREE.CylinderGeometry(0.205, 0.205, 0.08, 20), plastik(topi), 0, 1.99, 0);
    tambah("pet", new THREE.BoxGeometry(0.3, 0.03, 0.16), plastik(topi), 0, 1.96, 0.2);
  }
  g.userData.bagian = bagian; g.userData.fase = Math.random() * 6;
  scene.add(g);
  return g;
}
/** Lencana peran: pil teks di atas kepala (selalu menghadap kamera) dan kartu identitas di dada. */
const LENCANA = [], vSementara = new THREE.Vector3();
/** Identitas tokoh, dua lapis:
 *  1) gelembung peran di atas kepala (selalu menghadap kamera, terbaca dari jauh, memudar bila terlalu dekat);
 *  2) pelat nama di dada kanan: pelat hitam, huruf putih tebal, seperti pelat nama seragam (tanpa lambang, tanpa pangkat).
 *  Pelat memakai bahan tanpa bayangan agar tetap kontras di ruang gelap. */
const WARNA_PERAN = { posko: "#3ee08f", lapangan: "#f2c14e", atas: "#38bdf8", rs: "#5eead4", jaga: "#a3b18a", komando: "#e8b04a" };
const SINGKAT = [[/^ANALIS POSKO · /, "ANALIS "], [/^TIM · /, ""], [/ BARANG BUKTI$/, ""], [/^PETUGAS POS JAGA$/, "PENJAGA POS"], [/^PETUGAS LOKET$/, "LOKET"]];
function lencana(t, teks, kelompok = "posko") {
  // 1) Gelembung peran di atas kepala
  const label = teks.replace(/^TIM · /, "");                                                      // warna titik kuning sudah menandai Tim Lapangan
  const w = WARNA_PERAN[kelompok] || "#e6edf7", c = document.createElement("canvas"), k = c.getContext("2d"), huruf = "700 34px system-ui, sans-serif";
  k.font = huruf; const lebar = Math.ceil(k.measureText(label).width) + 60; c.width = lebar; c.height = 56;
  k.font = huruf; k.fillStyle = "rgba(6,12,20,.88)"; k.beginPath(); k.roundRect(3, 3, lebar - 6, 50, 25); k.fill();
  k.strokeStyle = w; k.lineWidth = 4; k.stroke(); k.fillStyle = w; k.beginPath(); k.arc(28, 28, 8, 0, Math.PI * 2); k.fill();
  k.fillStyle = "#f1f5f9"; k.textBaseline = "middle"; k.fillText(label, 44, 30);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false }));
  sp.scale.set(0.19 * (lebar / 56), 0.19, 1); sp.position.y = 2.38; sp.renderOrder = 5; t.add(sp); LENCANA.push(sp);
  // 2) Pelat nama di dada kanan. Sisi kanan pemakai = -x lokal (tokoh menghadap +z).
  //    Dada tokoh adalah sisi depan prisma 4 sisi yang diputar 45° lalu dipipihkan, sehingga bidangnya
  //    sedikit menyerong (normal ±16° ke +x) dan condong ke belakang ke arah bahu. Pelat ditempel sejajar bidang itu.
  const nama = SINGKAT.reduce((x, [re, ganti]) => x.replace(re, ganti), teks);
  const cp = document.createElement("canvas"), kp = cp.getContext("2d"); cp.width = 640; cp.height = 268;
  kp.fillStyle = "#0a0a0a"; kp.fillRect(0, 0, 640, 268);
  kp.strokeStyle = "#cfd4da"; kp.lineWidth = 10; kp.strokeRect(7, 7, 626, 254);                   // bingkai perak tipis
  // Huruf balok dipadatkan (hingga 78% lebar) seperti pelat nama seragam, supaya hurufnya setinggi mungkin.
  const hp = (u) => `900 ${u}px system-ui, -apple-system, sans-serif`;
  const muat = (txt, u) => { for (;; u -= 2) { kp.font = hp(u); const w = kp.measureText(txt).width; if (w * 0.78 <= 586 || u <= 28) return { u, sx: Math.min(1, 586 / w) }; } };
  let baris = [nama], uk = muat(nama, 128).u;
  if (nama.includes(" ")) {                                                                         // dua baris bila hurufnya jadi lebih besar
    const kata = nama.split(" "); let terbaik = null;
    for (let n = 1; n < kata.length; n++) { const a = kata.slice(0, n).join(" "), b = kata.slice(n).join(" "), u2 = Math.min(muat(a, 104).u, muat(b, 104).u); if (!terbaik || u2 > terbaik.u2) terbaik = { a, b, u2 }; }
    if (terbaik.u2 > uk * 1.12) { baris = [terbaik.a, terbaik.b]; uk = terbaik.u2; }
  }
  kp.fillStyle = "#ffffff"; kp.textAlign = "center"; kp.textBaseline = "middle";
  baris.forEach((b, n) => {
    kp.font = hp(uk); const sx = Math.min(1, 586 / kp.measureText(b).width);
    kp.save(); kp.translate(320, baris.length === 1 ? 140 : n ? 194 : 80); kp.scale(sx, 1); kp.fillText(b, 0, 0); kp.restore();
  });
  const txp = new THREE.CanvasTexture(cp); txp.colorSpace = THREE.SRGBColorSpace; txp.anisotropy = 8;
  const pelat = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.105), new THREE.MeshBasicMaterial({ map: txp, toneMapped: false }));
  pelat.position.set(-0.104, 1.40, 0.201); pelat.rotation.set(-0.066, 0.283, 0, "YXZ");            // bertumpu di dada kanan, tepi luar 3 cm dari sisi badan
  if (t.userData.penjaga) pelat.translateZ(0.009);                                                 // rompi penjaga sedikit menonjol di tengah dada
  t.userData.bagian.tubuh.add(pelat);
  t.userData.lencana = sp; t.userData.pelatNama = pelat; t.userData.peranNama = nama;
  return sp;
}
let _wajah = null;
function teksturWajah() {
  if (_wajah) return _wajah;
  const c = document.createElement("canvas"); c.width = 128; c.height = 96; const k = c.getContext("2d");
  k.fillStyle = "#1b1b1b"; k.beginPath(); k.arc(42, 34, 8, 0, 7); k.arc(86, 34, 8, 0, 7); k.fill();
  k.strokeStyle = "#1b1b1b"; k.lineWidth = 6; k.beginPath(); k.arc(64, 50, 26, 0.2 * Math.PI, 0.8 * Math.PI); k.stroke();
  _wajah = new THREE.CanvasTexture(c); _wajah.colorSpace = THREE.SRGBColorSpace; return _wajah;
}
function benda(id, x, z, label, opsi = {}) {
  BENDA[id] = { id, pos: new THREE.Vector3(x, 0, z), label, ...opsi };
  BENDA[id].papanSprite = papanNama((opsi.papan || label.split(":")[0]).split(" · ")[0], x, opsi.tinggiPapan || 2.6, z, 0.5, "#d6ffe9");
  BENDA[id].papanSprite.material.opacity = 0;
}
const LAMPU = [], PANEL_LAMPU = [];
function lampuRuang(x, z, c, kuat = 16, jangkau = 15) {
  const l = new THREE.PointLight(c, kuat, jangkau, 1.8); l.position.set(x, 2.45, z); scene.add(l); LAMPU.push({ l, kuat, x, z });
  const p = panelLampu(c); p.position.set(x, 2.58, z); scene.add(p); PANEL_LAMPU.push(p);
  return l;
}

function bangunDunia() {
  // Kualitas: Rendah (tanpa bayangan, piksel 1x), Seimbang (bayangan 1024, piksel ≤1,5x), Tinggi (bayangan 2048 lembut, piksel ≤2x).
  const Q = { rendah: { aa: false, px: 1, bayang: 0 }, seimbang: { aa: true, px: 1.5, bayang: 1024 }, tinggi: { aa: true, px: 2, bayang: 2048 } }[S.kualitas] || { aa: true, px: 1.5, bayang: 1024 };
  renderer = new THREE.WebGLRenderer({ antialias: Q.aa, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, Q.px));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = Q.bayang > 0; renderer.shadowMap.type = Q.bayang > 1024 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  $("#dunia").append(renderer.domElement);
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b14);
  scene.fog = new THREE.Fog(0x070b14, 28, 62);
  kamera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0x9fb8e0, 0x1a1e26, 0.55));
  const bulan = new THREE.DirectionalLight(0xc8d8ff, 0.95);
  bulan.position.set(10, 22, 8); bulan.castShadow = true;
  bulan.shadow.mapSize.set(Q.bayang || 512, Q.bayang || 512); bulan.shadow.radius = 4; bulan.shadow.bias = -0.0004;
  Object.assign(bulan.shadow.camera, { left: -35, right: 35, top: 25, bottom: -25, far: 80 });
  scene.add(bulan);
  layarGrafik = new LayarGrafik();
  layarTrafik = new LayarGrafik("TRAFIK PORTAL NORMAL", "BANJIR TRAFIK TERDETEKSI");

  // Halaman dan lorong
  const rumput = teksturRumput(); rumput.repeat.set(18, 12);
  const tanah = new THREE.Mesh(new THREE.PlaneGeometry(90, 60), bahan.tekstur(rumput, { roughness: 1 }));
  tanah.rotation.x = -Math.PI / 2; tanah.receiveShadow = true; scene.add(tanah);
  const beton = teksturBeton(); beton.repeat.set(12, 1.5);
  const lorong = new THREE.Mesh(new THREE.PlaneGeometry(58, 6), bahan.tekstur(beton, { roughness: 0.5 }));
  lorong.rotation.x = -Math.PI / 2; lorong.position.set(6, 0.005, 0); lorong.receiveShadow = true; scene.add(lorong);
  for (const z of [-2.6, 2.6]) { const garis = new THREE.Mesh(new THREE.PlaneGeometry(56, 0.1), bahan.standar(0xd9a514)); garis.rotation.x = -Math.PI / 2; garis.position.set(6, 0.012, z); scene.add(garis); }
  kotak(0.3, 2.6, 6, "dinding", -23, 1.3, 0, true);                       // ujung barat
  kotak(16, 2.6, 0.3, "dinding", -14, 1.3, -15.2, true);                   // dinding luar (pembatas)
  // Ruang-ruang (lihat denah di Panduan): posko & server di utara, Dansat & genset di selatan
  ruang(-22, -15, -6, -3, teksturUbin("#1b4744", "#0b1d1c"), "selatan", -14);   // Posko SOC
  ruang(6, -13, 18, -3, teksturLantaiAngkat(), "selatan", 12);                     // Ruang Server
  ruang(6, 3, 18, 13, teksturBeton("#5b5048"), "utara", 12);                      // Ruang Genset (OT)
  ruang(-18, 3, -6, 13, teksturUbin("#5a4836", "#2b2118", 3), "utara", -12);      // Ruang Dansat
  ruang(-5.7, -12, 5.7, -3, teksturLantaiAngkat(), "selatan", 0);                 // Ruang Jaringan
  ruang(-5.7, 3, 5.7, 13, teksturUbin("#d9dee6", "#9aa3b2", 4), "utara", 3.6);     // Sayap RS Kesdam: Ruang OK/ICU dan Farmasi
  kotak(5, 2.6, 0.3, "dinding", -20.5, 1.3, 3, true);
  kotak(4, 2.6, 0.3, "dinding", 20, 1.3, -3, true); kotak(4, 2.6, 0.3, "dinding", 20, 1.3, 3, true);
  // batas luar halaman
  DINDING.push({ x1: -23.5, x2: 46, z1: -16, z2: -15.6 }, { x1: -23.5, x2: 46, z1: 14.5, z2: 15 }, { x1: 45.6, x2: 46, z1: -16, z2: 15 },
    { x1: -6, x2: 6, z1: -16, z2: -12.2 }, { x1: -6, x2: 6, z1: 13.2, z2: 15 }, { x1: 18, x2: 34, z1: -16, z2: -3.1 }, { x1: 18, x2: 22, z1: 3.1, z2: 15 },
    { x1: -23.5, x2: -22, z1: -16, z2: 15 }, { x1: -23.5, x2: -18, z1: 3, z2: 15 });
  // Lampu lorong: deret panel dingin
  for (const x of [-16, -6, 4, 14]) { const l = new THREE.PointLight(0xdfe8ff, 6, 9, 1.8); l.position.set(x, 2.5, 0); scene.add(l); }

  papanPintu("POSKO SOC", -14, -3, 1);
  papanPintu("RUANG SERVER", 12, -3, 1);
  papanPintu("RUANG GENSET (OT)", 12, 3, -1);
  papanPintu("RUANG DANSAT", -12, 3, -1);
  papanPintu("RUANG JARINGAN", 0, -3, 1);
  papanNama("GERBANG TIMUR · KURIR", 24, 3.6, 0, 0.55);

  // Suasana per zona: Posko hijau-cyan, Server biru dingin, Genset amber, Dansat hangat.
  lampuRuang(-17, -9, 0x7fe8d6); lampuRuang(-11, -9, 0x7fe8d6);
  lampuRuang(10, -8, 0x6f8dff, 18); lampuRuang(15, -8, 0x6f8dff, 14);
  lampuRuang(12, 8, 0xffb26b, 20);
  lampuRuang(-12, 7, 0xffe7c2, 14);
  lampuRuang(0, -8, 0x9a8cff, 14);
  // Lampu peringatan merah per ruang: berdenyut saat postur KRITIS.
  lampuAlarm = [[-14, -3], [12, -3], [12, 3], [0, -3]].map(([x, z]) => {
    const dalam = z < 0 ? -1 : 1;     // arah ke dalam ruang
    const l = new THREE.PointLight(0xff2233, 0, 14, 1.6); l.position.set(x, 2.3, z + dalam * 3); scene.add(l);
    const b = pasang(lampuPutar(), x + 1.9, 2.63, z); return { l, b };
  });

  // Posko SOC: dinding monitor, meja Pusat Keputusan, konsol latihan, printer, papan evaluasi
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512;
  monitorCtx = c.getContext("2d"); monitorTex = new THREE.CanvasTexture(c); monitorTex.colorSpace = THREE.SRGBColorSpace;
  const layar = new THREE.Mesh(new THREE.PlaneGeometry(6, 3), new THREE.MeshBasicMaterial({ map: monitorTex, toneMapped: false }));
  layar.position.set(-14, 1.9, -14.78); scene.add(layar);
  kotak(6.3, 3.2, 0.12, 0x0b0f16, -14, 1.9, -14.9);
  const sinarLayar = new THREE.PointLight(0x5fa8ff, 6, 8, 2); sinarLayar.position.set(-14, 1.8, -13.6); scene.add(sinarLayar);
  for (const x of [-18.8, -9.2]) { const lg = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.3), layarGrafik.bahan); lg.position.set(x, 1.7, -14.78); scene.add(lg); kotak(2.3, 1.4, 0.1, 0x0b0f16, x, 1.7, -14.88); }
  // Tiga stasiun sejajar menghadap dinding layar (lorong 2,15 m antarmeja): Analis L1 · Operator · Analis L2.
  pasang(mejaKerja(3.2, layarGrafik.bahan, 3), -14, 0, -11.4); tabrak(-14, -11.4, 3.2, 1.2);
  pasang(mejaKerja(2.1, layarGrafik.bahan, 2), -18.8, 0, -11.4); tabrak(-18.8, -11.4, 2.1, 1.2);
  pasang(mejaKerja(2.1, layarGrafik.bahan, 2), -9.2, 0, -11.4); tabrak(-9.2, -11.4, 2.1, 1.2);
  for (const x of [-18.8, -9.2]) pasang(kursi(), x, 0, -10.45, 0);
  benda("pusat", -16.0, -10.2, "Pusat Keputusan", { tahan: true, papan: "PUSAT KEPUTUSAN" });
  pasang(mejaKerja(1.8, layarGrafik.bahan, 1), -20, 0, -6.5, Math.PI); tabrak(-20, -6.5, 1.8, 1.2);
  benda("konsol", -20, -5.4, "Konsol latihan: mulai skenario", { papan: "KONSOL LATIHAN" });
  PRINTER = pasang(printer(), -7.5, 0, -6, Math.PI); tabrak(-7.5, -6, 1, 0.8);       // baki keluar menghadap pengguna
  benda("printer", -7.5, -4.9, "Printer: cetak LAPSIT", { papan: "PRINTER" });
  const cpE = document.createElement("canvas"); cpE.width = 512; cpE.height = 384;
  papanEvaluasiCtx = cpE.getContext("2d"); papanEvaluasiTex = new THREE.CanvasTexture(cpE); papanEvaluasiTex.colorSpace = THREE.SRGBColorSpace;
  const papanE = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.1), new THREE.MeshStandardMaterial({ map: papanEvaluasiTex, roughness: 0.35 }));
  papanE.position.set(-21.78, 1.55, -10); papanE.rotation.y = Math.PI / 2; scene.add(papanE);
  kotak(0.06, 2.25, 2.95, 0xbfc6d0, -21.82, 1.55, -10);
  benda("papan", -20.6, -10, "Papan evaluasi: langkah 7", { papan: "PAPAN EVALUASI" });
  pasang(tanaman(), -21.2, 0, -14.2); pasang(tanaman(), -6.8, 0, -14.2);
  bangunAnalis();
  pasang(kursi(), -14, 0, -10.45, 0); tabrak(-14, -10.45, 0.55, 0.55);                // kursi Operator di tengah meja utama
  benda("kursi", -14, -9.45, "Kursi Operator: duduk, buka Dasbor Operator", { papan: "KURSI OPERATOR" });

  // Ruang Server: rak server, Brankas Bukti, kotak sakelar terkelola
  for (let i = 0; i < 4; i++) { const rak = pasang(rakServer(), 8 + i * 1.4, 0, -12); tabrak(8 + i * 1.4, -12, 1, 0.9); PENGHALANG.push(rak.children[0]); }
  // LED rak: berkedip hijau saat normal, merah saat insiden belum ditahan (hiasan; bukan telemetri).
  ledRak = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.03, 0.02), new THREE.MeshBasicMaterial({ toneMapped: false }), 4 * 3 * 12);
  const m4 = new THREE.Matrix4(); let n = 0;
  for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) for (let b = 0; b < 12; b++) {
    m4.setPosition(8 + r * 1.4 - 0.25 + k * 0.25, 0.35 + b * 0.15, -11.53); ledRak.setMatrixAt(n, m4); ledRak.setColorAt(n++, warnaLed.set(0x3ee08f));
  }
  scene.add(ledRak);
  BRANKAS = pasang(brankas(), 16.4, 0, -12); tabrak(16.4, -12, 1.3, 1);
  const ringBrankas = bingkaiPeringatan(2.2, 1.6); ringBrankas.position.set(16.4, 0, -11.4); scene.add(ringBrankas);
  benda("brankas", 16.4, -10.8, "Brankas Bukti: ambil paket serah terima", { papan: "BRANKAS BUKTI" });
  pasang(sakelarDinding(), 7.3, 0, -3.35);
  const ringSakelar = bingkaiPeringatan(2, 1.4); ringSakelar.position.set(7.3, 0, -4.3); scene.add(ringSakelar);
  benda("sakelar", 7.3, -5.2, "Sakelar terkelola: cabut jalur OT langsung", { papan: "SAKELAR ZONA KENDALI" });

  // Ruang Genset (OT): genset dengan kipas berputar (tetap menyala), panel kendali lokal
  gensetObj = pasang(genset(), 13, 0, 10); tabrak(13, 10.3, 4.3, 3);
  const ringGenset = bingkaiPeringatan(5.2, 4.2); ringGenset.position.set(13, 0, 10.2); scene.add(ringGenset);
  kipas = new THREE.Group();
  for (let i = 0; i < 5; i++) { const bilah = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.02), bahan.logam(0x2a2d30)); bilah.position.y = 0.31; const poros = new THREE.Group(); poros.rotation.z = (i / 5) * Math.PI * 2; poros.add(bilah); kipas.add(poros); }
  kipas.position.set(13, 1.05, 8.9); scene.add(kipas);
  const cp = document.createElement("canvas"); cp.width = 512; cp.height = 256;
  panelGensetCtx = cp.getContext("2d"); panelGensetTex = new THREE.CanvasTexture(cp); panelGensetTex.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), new THREE.MeshBasicMaterial({ map: panelGensetTex, toneMapped: false }));
  panel.position.set(17.8, 1.7, 9); panel.rotation.y = -Math.PI / 2; scene.add(panel);
  kotak(0.1, 1.05, 1.95, 0x1b2230, 17.86, 1.7, 9);
  kotak(0.8, 1.2, 0.4, 0x2e3b52, 8, 0.6, 11.8, true);
  benda("genset", 13, 8.2, "Genset: cek fisik (langkah 5)", { papan: "GENSET RS KESDAM" });
  const teknisi = tokoh(0xe0761c, 0x2d3a52, 0xe0761c); teknisi.position.set(9.5, 0, 9.5); teknisi.rotation.y = Math.PI / 2; teknisi.userData.peran = "menengok"; lencana(teknisi, "TEKNISI OT", "lapangan");
  NPC.push(teknisi);

  // Jam empat zona waktu di atas layar utama, papan kesiapsiagaan di samping pintu, peta skematis Nusantara, papan regu jaga.
  DEKOR.jam = kanvasPapan(1024, 80, -14, 3.62, -14.78, 0, 6, 0.47);
  DEKOR.siaga = kanvasPapan(384, 240, -10.4, 1.75, -2.83, 0, 1.4, 0.88);
  DEKOR.peta = kanvasPapan(1024, 576, -6.17, 1.65, -10, -Math.PI / 2, 3.4, 1.9);
  benda("peta", -7.3, -10, "Peta taktis: alur pelaporan berjenjang", { papan: "PETA TAKTIS NUSANTARA" });
  const roster = kanvasPapan(512, 384, -17.84, 1.65, 8, Math.PI / 2, 1.8, 1.35);
  roster.k.fillStyle = "#101820"; roster.k.fillRect(0, 0, 512, 384); roster.k.fillStyle = "#3ee08f"; roster.k.font = "700 30px system-ui, sans-serif"; roster.k.fillText("REGU JAGA POSKO SIBER", 24, 46);
  ["Operator jaga", "Analis L1 · triase", "Analis L2 · penanganan", "Analis L3 · forensik", "Petugas Bukti", "Teknisi OT · Teknisi Jaringan", "Perwira Penghubung", "Petugas Meja Layanan"].forEach((t, i) => { roster.k.fillStyle = "#e2e8f0"; roster.k.font = "500 24px system-ui, sans-serif"; roster.k.fillText(`${i + 1}. ${t}`, 30, 92 + i * 36); });
  roster.tx.needsUpdate = true;
  gambarPeta();

  // Papan neon dan tanda KELUAR (gaya ruang operasi), papan skema alamat di Ruang Jaringan.
  neon(["POSKO SOC", "PUSAT OPERASI KEAMANAN SIBER"], -21.84, 2.05, -13, Math.PI / 2, 2.6, 1.0, "#3ee08f");
  neon(["RUANG JARINGAN", "LAB-01"], 5.54, 2.1, -10.5, -Math.PI / 2, 2.0, 0.8, "#5eead4");
  for (const [x, z, ry] of [[-14, -3.2, Math.PI], [12, -3.2, Math.PI], [0, -3.2, Math.PI], [12, 3.2, 0], [-12, 3.2, 0], [3.6, 3.2, 0]]) neon(["KELUAR"], x, 2.45, z, ry, 0.7, 0.24, "#3ee08f", true);
  const ip = kanvasPapan(640, 400, 5.53, 1.6, -6.4, -Math.PI / 2, 2.4, 1.5);
  ip.k.fillStyle = "#04121a"; ip.k.fillRect(0, 0, 640, 400); ip.k.strokeStyle = "#3ee08f"; ip.k.lineWidth = 4; ip.k.strokeRect(6, 6, 628, 388);
  ip.k.fillStyle = "#3ee08f"; ip.k.font = "700 30px ui-monospace, monospace"; ip.k.fillText("SKEMA ALAMAT (CONTOH)", 26, 50);
  [["SEGMEN", "VLAN", "SUBNET"], ["Kantor posko", "10", "192.0.2.0/26"], ["Portal pasien", "20", "192.0.2.64/27"], ["Server SIMRS", "30", "192.0.2.96/27"], ["Zona kendali OT", "40", "192.0.2.112/28"], ["Manajemen", "99", "192.0.2.128/27"]]
    .forEach((r, i) => { ip.k.fillStyle = i ? "#e2e8f0" : "#93a4bd"; ip.k.font = `${i ? 500 : 700} 24px ui-monospace, monospace`; ip.k.fillText(r[0], 26, 100 + i * 50); ip.k.fillText(r[1], 300, 100 + i * 50); ip.k.fillText(r[2], 390, 100 + i * 50); });
  ip.k.fillStyle = "#93a4bd"; ip.k.font = "500 16px system-ui, sans-serif"; ip.k.fillText("Blok dokumentasi RFC 5737; bukan alamat sungguhan.", 26, 386); ip.tx.needsUpdate = true;

  // Poster doktrin di dinding (teks sendiri, tanpa lambang)
  for (const [teks, x, z, ry] of [
    [["BUKTI DULU,", "BARU PUTUS."], -21.84, -6.2, Math.PI / 2],
    [["YANG DIPUTUS JALURNYA,", "BUKAN LISTRIKNYA."], 17.84, 6, -Math.PI / 2],
    [["KASUS BERAT: BUKTI", "DIANTAR HARI ITU JUGA."], 17.84, -6.4, -Math.PI / 2],
    [["TOMBOL DITAHAN,", "BUKAN DIKLIK."], -5.54, -8, Math.PI / 2],
  ]) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 320; const g = c.getContext("2d");
    g.fillStyle = "#07110f"; g.fillRect(0, 0, 512, 320); g.strokeStyle = "#3ee08f"; g.lineWidth = 8; g.strokeRect(14, 14, 484, 292);
    g.fillStyle = "#3ee08f"; g.font = "800 40px system-ui, sans-serif"; g.textAlign = "center";
    teks.forEach((t, i) => g.fillText(t, 256, 140 + i * 56));
    g.font = "600 20px ui-monospace, monospace"; g.fillStyle = "#93a4bd"; g.fillText("NUSANTARA SHIELD · DOKTRIN POSKO", 256, 62);
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.94), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }));
    m.position.set(x, 1.7, z); m.rotation.y = ry; scene.add(m);
  }

  // Ruang Jaringan: rak firewall dan portal, konsol jaringan dengan grafik trafik
  bahanPortJaringan = new THREE.MeshBasicMaterial({ color: 0x3ee08f, toneMapped: false });
  for (const x of [-4.2, -2.8, -1.4]) {
    const rak = pasang(rakServer(), x, 0, -11.2); tabrak(x, -11.2, 1, 0.9); PENGHALANG.push(rak.children[0]);
    rak.add(isiRakJaringan(bahanPortJaringan)); RAK_PINTU.push(rak);
  }
  pasang(mejaKerja(2.4, layarTrafik.bahan, 2), 2.6, 0, -9.6); tabrak(2.6, -9.6, 2.4, 1.2);
  pasang(kursi(), 2.6, 0, -8.6, Math.PI);
  const lgT = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.7), layarTrafik.bahan); lgT.position.set(2.6, 1.85, -11.82); scene.add(lgT); kotak(3.1, 1.8, 0.1, 0x0b0f16, 2.6, 1.85, -11.9);
  benda("rak", 2.6, -8.1, "Rak jaringan: mode hemat portal", { papan: "RAK JARINGAN" });
  const jagaJaringan = tokoh(0x1e4d5c, 0x1f2937, 0x163844); jagaJaringan.position.set(0.4, 0, -8.8); jagaJaringan.rotation.y = -Math.PI / 3; jagaJaringan.userData.peran = "menengok"; NPC.push(jagaJaringan); lencana(jagaJaringan, "JAGA JARINGAN");
  benda("jagaJaringan", 0.5, -8.2, "Petugas jaga Ruang Jaringan: laporan status rak", { papan: "PETUGAS JAGA JARINGAN" });
  ASET_JARINGAN.firewall = pasang(rakServer(), -4.8, 0, -6.2, Math.PI / 2); tabrak(-4.8, -6.2, 0.9, 1.0);
  ASET_JARINGAN.firewall.add(isiRakJaringan(bahanPortJaringan));
  benda("firewall", -3.9, -6.2, "Firewall perimeter dan sensor IDS/IPS", { papan: "FIREWALL & SENSOR IDS" });
  ASET_JARINGAN.antena = pasang(menaraAntena(), 30, 0, 8.5); tabrak(30, 8.5, 1.0, 1.0);
  benda("antena", 30, 7, "Menara VSAT dan radio: tautan satuan", { papan: "MENARA VSAT & RADIO" });
  ASET_JARINGAN.simrs = pasang(rakServer(), 14.2, 0, -12); tabrak(14.2, -12, 1, 0.9); ASET_JARINGAN.simrs.add(isiRakJaringan(bahanPortJaringan));
  benda("simrs", 14.2, -10.8, "Server SIMRS dan basis data rekam medis", { papan: "SERVER SIMRS" });
  benda("cctv", 10.5, -4.4, "Kamera CCTV IP dan NVR", { papan: "KAMERA CCTV · NVR" });
  ASET_JARINGAN.akses = [pasang(panelAksesPintu(), 13.6, 1.35, -2.82, 0), pasang(panelAksesPintu(), 13.6, 1.35, 2.82, Math.PI)];
  // Lorong: meja Layanan Informasi untuk mengabari pengguna portal
  pasang(mejaKayu(2), 0, 0, 1.9, Math.PI); tabrak(0, 1.9, 2, 1.2);
  benda("info", 0, 0.7, "Meja Layanan: telepon Admin RS, kabari pengguna", { papan: "MEJA LAYANAN · ADMIN RS KESDAM" });
  bangunRS();

  // Ruang Dansat
  pasang(mejaKayu(3), -12, 0, 9.5, Math.PI); tabrak(-12, 9.5, 3, 1.2);
  pasang(kursi(), -12, 0, 10.6, 0);
  pasang(lemariBuku(), -16.6, 0, 12.6); pasang(lemariBuku(), -7.4, 0, 12.6);
  pasang(tanaman(), -17.3, 0, 3.8);
  const dansat = tokoh(0x3c4a2f, 0x2a3222, 0x1e2a1a); dansat.position.set(-12, 0, 10.9); dansat.rotation.y = Math.PI; dansat.userData.peran = "diam"; lencana(dansat, "DANSAT", "komando"); dansatNPC = dansat;
  NPC.push(dansat);
  benda("dansat", -12, 8.1, "Dansat: serahkan LAPSIT dan bukti", { papan: "DANSAT" });
  bangunMejaDansat();

  // Gerbang timur: kendaraan dan kurir satuan atasan
  truk = pasang(kendaraan(), 27.3, 0, -1.5);
  for (const z of [-3, 3]) kotak(0.5, 1.6, 0.5, 0x5d6676, 22.2, 0.8, z);
  const kurir = tokoh(0x2f4f7a, 0x1f2a3a, 0x1f2a3a); kurir.position.set(27, 0, 1.2); kurir.rotation.y = -Math.PI / 2; kurir.userData.peran = "diam"; lencana(kurir, "KURIR BARANG BUKTI", "atas");
  NPC.push(kurir); kurirNPC = kurir;
  kotakBuktiKurir = kotakBuktiForensik(); kotakBuktiKurir.position.set(0.05, -0.68, 0.14); kotakBuktiKurir.visible = false; kurir.userData.bagian.lenganKanan.add(kotakBuktiKurir);
  bangunMarkas(); bangunCCTV();
  benda("kurir", 26, 1.2, "Kurir satuan atasan: serahkan bukti", { papan: "KURIR SATUAN ATASAN" });
  const lampuGerbang = new THREE.PointLight(0xffe2b0, 10, 12, 1.8); lampuGerbang.position.set(24, 3, 0); scene.add(lampuGerbang);

  // Pemain dan penanda
  pemain = tokoh(0x55693f, 0x2f3a28); pemain.position.set(-14, 0, 0); lencana(pemain, "OPERATOR");
  // Kerucut pandang tipis di lantai: arah hadap tokoh terbaca dari jauh.
  const kerucut = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24, -0.38, 0.76), new THREE.MeshBasicMaterial({ color: 0x9fe8c4, transparent: true, opacity: 0.12, depthWrite: false }));
  kerucut.rotation.x = -Math.PI / 2; kerucut.rotation.z = Math.PI / 2; kerucut.position.y = 0.03; pemain.add(kerucut);
  // Barang yang dibawa terlihat di tangan kanan: flashdisk bersegel dan map LAPSIT merah.
  const tangan = pemain.userData.bagian.lenganKanan;
  barangBukti = new THREE.Group();
  const fd = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.17), new THREE.MeshStandardMaterial({ color: 0xc9d1dc, metalness: 0.7, roughness: 0.3 }));
  const segel = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.035, 0.04), warna(0xc8102e)); segel.position.z = 0.05;
  barangBukti.add(fd, segel); barangBukti.position.set(0, -0.74, 0.1); barangBukti.visible = false; tangan.add(barangBukti);
  barangLapsit = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.26), warna(0xb0202a));
  barangLapsit.position.set(0.06, -0.62, 0.12); barangLapsit.visible = false; tangan.add(barangLapsit);
  // Garis penuntun di lantai: titik-titik hijau dari tokoh ke sasaran, lewat pintu.
  titikJalur = new THREE.InstancedMesh(new THREE.CircleGeometry(0.11, 12), new THREE.MeshBasicMaterial({ color: 0x3ee08f, transparent: true, opacity: 0.75, toneMapped: false }), 200);
  titikJalur.count = 0; titikJalur.frustumCulled = false; scene.add(titikJalur);
  cincin = new THREE.Mesh(new THREE.RingGeometry(0.7, 0.95, 40), new THREE.MeshBasicMaterial({ color: 0x3ee08f, side: THREE.DoubleSide, transparent: true, opacity: 0.85, toneMapped: false }));
  cincin.rotation.x = -Math.PI / 2; cincin.position.y = 0.03; scene.add(cincin);
  sinar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 6, 8), new THREE.MeshBasicMaterial({ color: 0x3ee08f, transparent: true, opacity: 0.3, toneMapped: false }));
  scene.add(sinar);
  // Cincin sorot benda terdekat dan penanda tujuan klik.
  cincinDekat = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, toneMapped: false }));
  cincinDekat.rotation.x = -Math.PI / 2; cincinDekat.position.y = 0.035; cincinDekat.visible = false; scene.add(cincinDekat);
  tandaKlik = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.28, 24), new THREE.MeshBasicMaterial({ color: 0x9fe8c4, transparent: true, opacity: 0.9, toneMapped: false }));
  tandaKlik.rotation.x = -Math.PI / 2; tandaKlik.position.y = 0.04; tandaKlik.visible = false; scene.add(tandaKlik);
  gambarMonitor();
  addEventListener("resize", () => { renderer.setSize(innerWidth, innerHeight); kamera.aspect = innerWidth / innerHeight; kamera.updateProjectionMatrix(); });
}

function gambarPapanEvaluasi() {
  if (!papanEvaluasiCtx) return;
  const g = papanEvaluasiCtx, ins = insiden("ot");
  g.fillStyle = "#f4f6f8"; g.fillRect(0, 0, 512, 384);
  g.fillStyle = "#1d2533"; g.font = "700 30px system-ui, sans-serif"; g.fillText("EVALUASI PASCA-INSIDEN", 24, 46);
  g.strokeStyle = "#2aa874"; g.lineWidth = 4; g.beginPath(); g.moveTo(24, 60); g.lineTo(380, 60); g.stroke();
  g.font = "500 24px system-ui, sans-serif";
  const baris = [["Bukti disegel dulu", selesai(0, "ot")], ["Jalur IT–OT diputus", selesai(1, "ot")], ["Cek fisik genset", selesai(4, "ot")], ["LAPSIT ke Dansat", !!S.berkas?.dansat], ["Bukti ke kurir", !!S.berkas?.bukti && !S.bawaan.some((b) => b.kind === "bukti")], ["Jalur OT dipulihkan", selesai(5, "ot")], ["Pelajaran ditulis", selesai(6, "ot")]];
  baris.forEach(([t, ok], i) => { g.fillStyle = ok ? "#1a8a5a" : "#7a8698"; g.fillText(`${ok ? "✔" : "□"}  ${t}`, 30, 104 + i * 38); });
  if (!ins && !S.tamat.ot) { g.fillStyle = "#7a8698"; g.font = "italic 20px system-ui, sans-serif"; g.fillText("(belum ada latihan berjalan)", 30, 372); }
  papanEvaluasiTex.needsUpdate = true;
}

function gambarPanelGenset() {
  if (!panelGensetCtx) return;
  const g = panelGensetCtx, ins = insiden("ot"), lokal = ins && selesai(1, "ot");
  g.fillStyle = "#101820"; g.fillRect(0, 0, 512, 256);
  g.fillStyle = "#93a4bd"; g.font = "600 24px ui-monospace, monospace"; g.fillText("PANEL GENSET RS KESDAM", 24, 40);
  g.fillStyle = RS.blackout ? "#ff5d6c" : "#3ee08f"; g.font = "800 54px system-ui, sans-serif"; g.fillText(RS.blackout ? "MATI (UJI)" : "MENYALA", 24, 112);
  g.fillStyle = lokal ? "#3ee08f" : ins ? "#ff5d6c" : "#e6edf7"; g.font = "600 28px system-ui, sans-serif";
  g.fillText(lokal ? "Kendali: LOKAL (jalur OT diputus)" : ins ? "Perintah asing via jaringan!" : "Kendali: jaringan + lokal", 24, 168);
  g.fillStyle = "#93a4bd"; g.font = "22px system-ui, sans-serif"; g.fillText("Genset tidak pernah dimatikan oleh Nusantara Shield", 24, 220);
  panelGensetTex.needsUpdate = true;
}
function gambarMonitor() {
  gambarPanelGenset(); gambarPapanEvaluasi();
  if (!monitorCtx) return;
  const g = monitorCtx, p = S.tele?.postur?.tingkat || "aman";
  g.fillStyle = "#08111f"; g.fillRect(0, 0, 1024, 512);
  g.fillStyle = "#93a4bd"; g.font = "600 30px ui-monospace, monospace"; g.fillText("NUSANTARA SHIELD · POSKO LURING · DATA SINTETIS", 30, 50);
  g.fillStyle = { aman: "#3ee08f", waspada: "#f2c14e", kritis: "#ff5d6c" }[p] || "#e6edf7";
  g.font = "800 72px system-ui, sans-serif"; g.fillText(p.toUpperCase(), 30, 135);
  const nama = { ot: ["Bukti", "Putus IT–OT", "Blokir akses", "LAPSIT", "Cek fisik", "Pulihkan", "Evaluasi"],
    ddos: ["Bukti", "Blokir banjir", "Mode hemat", "LAPSIT", "Info pengguna", "Normalkan"] };
  let y = 190;
  for (const k of Object.keys(KASUS)) {
    const ins = insiden(k), b = bukti(k);
    g.fillStyle = ins ? (selesai(1, k) ? "#f2c14e" : "#ff5d6c") : "#5b6b85"; g.font = "700 30px system-ui, sans-serif";
    g.fillText(`P${KASUS[k].prioritas} ${KASUS[k].singkat} · ${ins ? KASUS[k].nama : "normal"}${k === S.fokus && ins ? "  ◀ fokus" : ""}`, 30, y);
    if (ins) {
      g.font = "500 22px system-ui, sans-serif"; g.fillStyle = "#c9d4e5";
      g.fillText(b ? `Bukti ${b.nomor} · SHA-256 ${b.sha256.slice(0, 16)}…` : "Bukti: belum disegel", 30, y + 32);
      nama[k].forEach((n, i) => { const ok = ins.langkah_selesai?.[i]; g.fillStyle = ok ? "#3ee08f" : "#5b6b85"; g.fillText(`${ok ? "✓" : "○"} ${n}`, 30 + (i % 4) * 245, y + 66 + Math.floor(i / 4) * 30); });
      y += 150;
    } else y += 50;
  }
  monitorTex.needsUpdate = true;
}

// ------------------------------------------------------------------ gerak, kamera, interaksi
const tombolDitekan = new Set();
let dekat = null, menahan = null, waktuLalu = performance.now(), faseLangkah = 0, macet = 0;
function bertabrakan(x, z) {
  const r = 0.35;
  return DINDING.some((w) => x + r > w.x1 && x - r < w.x2 && z + r > w.z1 && z - r < w.z2);
}
function animasiTokoh(t, sekarang, jalan, lari) {
  const b = t.userData.bagian, f = sekarang / 1000 + t.userData.fase;
  if (jalan) {
    const s = Math.sin(faseLangkah);
    b.kakiKiri.rotation.x = s * 0.6; b.kakiKanan.rotation.x = -s * 0.6;
    b.lenganKiri.rotation.x = -s * 0.5;
    b.lenganKanan.rotation.x = S.bawaan.length ? -0.35 + s * 0.15 : s * 0.5;        // membawa barang: lengan agak ke depan
    b.tubuh.position.y = Math.abs(Math.cos(faseLangkah)) * (lari ? 0.06 : 0.035);
    b.tubuh.rotation.z = s * 0.03;
  } else {
    for (const k of ["kakiKiri", "kakiKanan", "lenganKiri"]) b[k].rotation.x *= 0.82;
    b.lenganKanan.rotation.x = b.lenganKanan.rotation.x * 0.82 + (S.bawaan.length && t === pemain ? -0.35 : 0) * 0.18;
    b.tubuh.position.y = Math.sin(f * 1.8) * 0.008;                                    // napas
    b.tubuh.rotation.z *= 0.8;
    b.badan.scale.set(1 + Math.sin(f * 1.8) * 0.012, 1, 0.55 * (1 + Math.sin(f * 1.8) * 0.02));
  }
}
function animasiNPC(sekarang) {
  for (const n of NPC) {
    if (n.userData.peran === "animasi") continue;
    const b = n.userData.bagian, f = sekarang / 1000 + n.userData.fase;
    b.tubuh.position.y = Math.sin(f * 1.7) * 0.008;
    if (n.userData.peran === "mengetik") { b.lenganKiri.rotation.x = -1.1 + Math.sin(f * 14) * 0.08; b.lenganKanan.rotation.x = -1.1 + Math.cos(f * 13) * 0.08; b.kepala.rotation.x = 0.15; }
    else if (n.userData.peran === "menengok") { b.kepala.rotation.y = Math.sin(f * 0.6) * 0.6; b.lenganKanan.rotation.x = -0.3 + Math.sin(f * 0.6) * 0.2; }
    else b.kepala.rotation.y = Math.sin(f * 0.3) * 0.15;
  }
}
function gerak(dt, sekarang) {
  let maju = (tombolDitekan.has("w") || tombolDitekan.has("arrowup") ? 1 : 0) - (tombolDitekan.has("s") || tombolDitekan.has("arrowdown") ? 1 : 0);
  let samping = (tombolDitekan.has("d") || tombolDitekan.has("arrowright") ? 1 : 0) - (tombolDitekan.has("a") || tombolDitekan.has("arrowleft") ? 1 : 0);
  const lari = tombolDitekan.has("shift");
  const p = pemain.position;
  let dx = 0, dz = 0;
  if (maju || samping) {
    jalurKlik = null; tandaKlik.visible = false;
    // arah relatif kamera: "maju" = menjauh dari kamera
    const fx = -Math.sin(kam.yaw), fz = -Math.cos(kam.yaw), rx = Math.cos(kam.yaw), rz = -Math.sin(kam.yaw);
    dx = fx * maju + rx * samping; dz = fz * maju + rz * samping;
  } else if (jalurKlik) {
    // Klik untuk berjalan: ikuti titik-titik jalur (lewat pintu), berhenti dekat tujuan.
    const [tx, tz] = jalurKlik[0], sisa = Math.hypot(tx - p.x, tz - p.z);
    const akhir = jalurKlik.length === 1;
    if (sisa < (akhir ? jalurKlik.berhenti || 0.2 : 0.35)) {
      jalurKlik.shift();
      if (!jalurKlik.length) { jalurKlik = null; tandaKlik.visible = false; }
    } else { dx = tx - p.x; dz = tz - p.z; }
  }
  const n = Math.hypot(dx, dz);
  if (!n) { animasiTokoh(pemain, sekarang, false); return; }
  dx /= n; dz /= n;
  const laju = (lari ? 6.5 : 3.8) * dt;
  const x0 = p.x, z0 = p.z;
  if (!bertabrakan(p.x + dx * laju, p.z)) p.x += dx * laju;
  if (!bertabrakan(p.x, p.z + dz * laju)) p.z += dz * laju;
  // Hadap berbelok halus, bukan melompat.
  const ingin = Math.atan2(dx, dz); let beda = ingin - pemain.rotation.y;
  beda = Math.atan2(Math.sin(beda), Math.cos(beda)); pemain.rotation.y += beda * Math.min(1, dt * 14);
  const pindah = Math.hypot(p.x - x0, p.z - z0);
  if (jalurKlik) { macet = pindah < laju * 0.2 ? macet + dt : 0; if (macet > 0.6) { jalurKlik = null; tandaKlik.visible = false; macet = 0; } }
  const fLama = faseLangkah; faseLangkah += pindah * (lari ? 3.2 : 3.6);
  if (Math.floor(fLama / Math.PI) !== Math.floor(faseLangkah / Math.PI)) suara.langkah(lari);
  animasiTokoh(pemain, sekarang, pindah > 0.001, lari);
}
// ------------------------------------------------------------------ kamera orang pertama (FPS) dan ketiga (TPS)
const fps = { aktif: false, pitch: 0 };
function bangunLengan() {
  const g = new THREE.Group();
  const lengan = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.5), warna(0x55693f)); lengan.position.set(0, 0, 0.1); g.add(lengan);
  const tangan = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.12), warna(0xc99a72)); tangan.position.set(0, 0.01, -0.21); g.add(tangan);
  const fd = barangBukti.clone(); fd.position.set(0, 0.06, -0.24); fd.rotation.set(0, 0, 0); g.add(fd);
  const lp = barangLapsit.clone(); lp.position.set(-0.05, 0.12, -0.22); lp.rotation.set(0.3, 0.4, 0); g.add(lp);
  g.userData = { fd, lp };
  g.position.set(0.3, -0.3, -0.5); g.rotation.set(0.12, -0.18, 0); g.scale.setScalar(0.8);
  g.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.depthTest = false; } o.renderOrder = 10; });
  kamera.add(g); scene.add(kamera);
  return g;
}
function alihKamera() {
  fps.aktif = !fps.aktif; fps.pitch = 0;
  if (!fps.lengan) fps.lengan = bangunLengan();
  fps.lengan.visible = fps.aktif;
  pemain.visible = !fps.aktif;
  $("#bidik").hidden = !fps.aktif;
  $("#tombol-kamera").textContent = fps.aktif ? "Kamera: FPS (V)" : "Kamera: TPS (V)";
  document.body.classList.toggle("mode-fps", fps.aktif);
  jalurKlik = null; tandaKlik.visible = false;
  if (!fps.aktif && document.pointerLockElement) document.exitPointerLock();
  catat(fps.aktif ? "Kamera orang pertama (FPS): klik layar untuk membidik dengan tetikus, Esc untuk melepas." : "Kamera orang ketiga (TPS).");
}
function kameraFPS() {
  const p = pemain.position, fx = -Math.sin(kam.yaw), fz = -Math.cos(kam.yaw);
  kam.yaw += (kam.yawT - kam.yaw) * 0.5;
  kamera.position.set(p.x + fx * 0.12, 1.66 + Math.abs(Math.sin(faseLangkah)) * 0.03, p.z + fz * 0.12);
  const c = Math.cos(fps.pitch);
  kamera.lookAt(kamera.position.x + fx * c, kamera.position.y + Math.sin(fps.pitch), kamera.position.z + fz * c);
  pemain.rotation.y = Math.atan2(fx, fz);
  const l = fps.lengan; if (l) {
    l.userData.fd.visible = S.bawaan.some((b) => b.kind === "bukti"); l.userData.lp.visible = S.bawaan.some((b) => b.kind === "lapsit");
    l.position.y = -0.3 + Math.sin(faseLangkah * 2) * 0.012 - (menahan ? 0.04 : 0); l.position.x = 0.3 + Math.cos(faseLangkah) * 0.01;
  }
}
function aturKamera(dt) {
  if (KOMANDO.aktif) { kameraKomando(); return; }
  if (fps.aktif) { kameraFPS(); return; }
  // Kamera teredam: yaw dan jarak mengejar nilai sasaran, bukan melompat.
  const k = Math.min(1, dt * 9);
  kam.yaw += (kam.yawT - kam.yaw) * k; kam.pitch += (kam.pitchT - kam.pitch) * k; kam.jarak += (kam.jarakT - kam.jarak) * Math.min(1, dt * 6);
  const p = DEMO.aktif && DEMO.sutradara && DEMO.fokus ? DEMO.fokus.position : pemain.position;
  const pusat = new THREE.Vector3(p.x, 1.6, p.z);
  // Kamera orang ketiga tidak boleh berada di balik dinding. Ruangan tanpa plafon, jadi bila pandangan
  // terhalang, kamera dinaikkan dulu (sudut lebih curam); baru bila tetap terhalang, kamera ditarik mendekat.
  const posisi = (pitch, jarak) => new THREE.Vector3(
    p.x + Math.sin(kam.yaw) * Math.cos(pitch) * jarak, 1.4 + Math.sin(pitch) * jarak, p.z + Math.cos(kam.yaw) * Math.cos(pitch) * jarak);
  const halang = (v) => { const arah = v.clone().sub(pusat), jauh = arah.length(); sorot.set(pusat, arah.normalize()); sorot.far = jauh; return sorot.intersectObjects(PENGHALANG, false)[0]; };
  let ingin = posisi(kam.pitch, kam.jarak), kena = halang(ingin);
  for (let pt = kam.pitch + 0.15; kena && pt <= 1.4; pt += 0.15) { const coba = posisi(pt, kam.jarak); if (!halang(coba)) { ingin = coba; kena = null; } }
  if (kena) { const arah = ingin.clone().sub(pusat).normalize(); ingin = pusat.clone().addScaledVector(arah, Math.max(0.8, kena.distance - 0.35)); kamera.position.copy(ingin); }
  else kamera.position.lerp(ingin, Math.min(1, dt * 8));
  kamera.lookAt(p.x, 1.4, p.z);
  // Kamera terdesak dinding sampai dekat sekali: tokoh dibuat tembus pandang agar tidak menutupi layar.
  const a = Math.max(0.15, Math.min(1, (kamera.position.distanceTo(pusat) - 1.2) / 1.6));
  if (Math.abs(a - (pemain.userData.alfa ?? 1)) > 0.02) {
    pemain.userData.alfa = a;
    pemain.traverse((o) => { if (o.isMesh && o.material && !o.userData.barang) { o.material.transparent = a < 1; o.material.opacity = a; o.material.depthWrite = a >= 1; o.material.needsUpdate = true; } });
  }
}
const INFO_BENDA = {
  konsol: ["Konsol latihan", "Memicu skenario latihan di server (POST /api/simulasi). Data sintetis; tidak bisa membuka kejadian sungguhan dari log asli."],
  pusat: ["Pusat Keputusan", "Meja Operator. Tombol isolasi wajib ditahan 0,6 detik: server memberi token tahan, menyegel bukti, menunggu jeda 1,2 detik, lalu memutus. Hanya peran Operator yang boleh."],
  printer: ["Printer LAPSIT", "Mencetak Laporan Situasi dari jejak tercatat: kronologi, tindakan, bukti, dan pemeriksaan isi wajib Peraturan BSSN 1/2024 Pasal 15 dengan tenggat 1 × 24 jam."],
  videowall: ["Dinding pantau CCTV 10 kanal", "CAM-01 sampai CAM-10 mengawasi genset, ruang server, posko, koridor, keberangkatan kurir, rute, Pos Jaga, pintu Markas, ruang serah terima, dan meja forensik. Setiap serah terima bukti dicatat bersama kanal yang merekamnya (Layar SOC > Riwayat). Kamera di dalam simulator; peragaan."],
  forensik: ["Meja forensik Satuan Atas", "Laptop forensik, pemblokir tulis perangkat keras (LED DAYA dan RO), dan media bukti. Media bukti hanya dibaca lewat pemblokir tulis, lalu sidik jarinya dicocokkan dengan LAPSIT posko."],
  papan: ["Papan evaluasi", "Langkah terakhir playbook. Server baru menutup insiden bila semua langkah sudah dicentang dan sidik jari bukti cocok."],
  sakelar: ["Sakelar terkelola zona kendali", "Gerbang antara jaringan kantor dan zona kendali OT (pengendali genset 192.0.2.120, Modbus/TCP 502). Di purwarupa perintah ke sakelar masih simulasi webhook."],
  brankas: ["Brankas Bukti", "Penyimpanan tulis-sekali. Bukti dienkripsi X25519 + AES-256-GCM ke kunci satuan atasan; posko pun tidak bisa membukanya. Setiap amplop punya sidik jari SHA-256."],
  genset: ["Genset RS Kesdam", "Menghidupi ruang operasi, ICU, dan lemari obat. Nusantara Shield tidak pernah mematikannya; yang diputus jalur jaringannya, genset pindah ke kendali lokal."],
  dansat: ["Dansat", "Pejabat yang menandatangani LAPSIT sebagai pihak yang mengetahui. Tanda tangan di simulator diperagakan."],
  kurir: ["Kurir satuan atasan", "Menerima flashdisk bersegel untuk kasus berat. Di satuan atasan, paket diperiksa dengan tools/brankas.py tanpa kunci apa pun. Serah terima diperagakan."],
  rak: ["Rak jaringan", "Firewall, penyaring trafik, dan server portal pasien (192.0.2.10:443). Port berkedip merah selama banjir trafik belum diblokir."],
  jagaJaringan: ["Petugas jaga Ruang Jaringan", "Menjaga akses fisik ke rak firewall dan portal. Tidak mengubah konfigurasi tanpa perintah Operator."],
  firewall: ["Firewall perimeter dan sensor IDS/IPS", "Batas antara internet dan jaringan RS. Sumber peringatan untuk impor log (Suricata) di Nusantara Shield."],
  antena: ["Menara VSAT dan radio", "Tautan komunikasi satuan. Suar berkedip merah selama ada serangan yang belum diputus (hiasan, bukan telemetri)."],
  simrs: ["Server SIMRS", "Sistem informasi rumah sakit dan rekam medis. Sasaran bernilai tinggi; latihan ransomware SIMRS ada di peta jalan simulator."],
  cctv: ["Kamera CCTV IP", "Merekam akses fisik ke ruang kritis. Rekaman ini juga bukti; integritasnya dijaga seperti log."],
  rsOk: ["Ruang OK dan ICU", "Meja operasi, ventilator, monitor vital, pompa infus: semua bergantung pada genset saat listrik PLN padam."],
  antrianRs: ["Loket pendaftaran RS", "Bergantung pada portal pasien. Saat DDoS, loket manual adalah kontinjensinya."],
  info: ["Layanan Informasi", "Meja komunikasi kepada pengguna. Langkah ini sengaja tetap dikerjakan manusia, bukan mesin."],
};
function infoBenda() {
  if (!dekat || DUNIA.jeda) return;
  const [judul, isi] = INFO_BENDA[dekat.id] || [dekat.label, ""];
  suara.bip();
  jelaskan({ tempat: "Info perangkat", judul, isi: [isi, "Alamat memakai blok dokumentasi RFC 5737; data latihan sintetis."] });
}
function teksPrompt(b) {
  if (b.id === "pusat" && insiden()) return S.fokus === "ddos" ? (selesai(1) ? "TEKAN · Pusat Keputusan: normalkan kapasitas portal" : "TAHAN · Pusat Keputusan: isolasi DDoS (bukti dulu)")
    : (selesai(1) ? "TEKAN · Pusat Keputusan: pulihkan jalur OT" : "TAHAN · Pusat Keputusan: isolasi genset (bukti dulu)");
  return b.label;
}
function cariDekat() {
  let terbaik = null, jarak = 1.9;
  if (fps.aktif) {
    // FPS: benda yang dibidik (di tengah layar, ≤ 3,2 m), bukan sekadar yang terdekat.
    const fx = -Math.sin(kam.yaw), fz = -Math.cos(kam.yaw); let sudutTerbaik = 0.42;
    for (const b of Object.values(BENDA)) {
      const dx = b.pos.x - pemain.position.x, dz = b.pos.z - pemain.position.z, d = Math.hypot(dx, dz);
      if (d > 3.2) continue;
      const sudut = d < 0.6 ? 0 : Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d)));
      if (sudut < sudutTerbaik) { sudutTerbaik = sudut; terbaik = b; }
    }
  } else
  for (const b of Object.values(BENDA)) {
    const d = Math.hypot(b.pos.x - pemain.position.x, b.pos.z - pemain.position.z);
    if (d < jarak) { jarak = d; terbaik = b; }
  }
  $("#bidik").classList.toggle("kena", !!terbaik);
  dekat = terbaik;
  const pr = $("#prompt"), teks = dekat ? teksPrompt(dekat) : "";
  if (pr.dataset.teks !== teks) {
    pr.dataset.teks = teks;
    if (dekat) { pr.replaceChildren(el("kbd", null, "E"), document.createTextNode(teks), el("span", "redup", "  ·  "), el("kbd", null, "B"), document.createTextNode("Info")); suara.bip(); }
    pr.hidden = !dekat;
  }
}
/** Label benda hanya muncul saat dekat, atau untuk sasaran tugas dari jarak sedang; memudar, tidak meloncat. */
/** Gelembung peran: pudar bila terlalu dekat/jauh; bila dua gelembung bertumpuk di layar, yang lebih dekat ke kamera
 *  yang tampil (yang lain memudar, pelat dada tetap terbaca). Mencegah teks saling tabrak di mode FPS maupun TPS. */
const vLayar = new THREE.Vector3();
function tampakBerantai(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }
function rapikanLencana(dt, kp) {
  const kanvas = renderer.domElement, H = kanvas.clientHeight || innerHeight, W = kanvas.clientWidth || innerWidth;
  const piksel = H / (2 * Math.tan(THREE.MathUtils.degToRad(kamera.fov) / 2)), calon = [];
  for (const sp of LENCANA) {
    sp.getWorldPosition(vSementara); const dk = vSementara.distanceTo(kp);
    let ingin = tampakBerantai(sp.parent) ? Math.max(0, Math.min(1, (dk - (fps.aktif ? 2.6 : 1.4)) / 1.4, (24 - dk) / 4)) : 0;
    if (ingin > 0) {
      vLayar.copy(vSementara).project(kamera);
      if (vLayar.z < 1 && Math.abs(vLayar.x) < 1.3 && Math.abs(vLayar.y) < 1.3) { const s = piksel / dk; calon.push({ sp, dk, x: (vLayar.x + 1) * W / 2, y: (1 - vLayar.y) * H / 2, w: sp.scale.x * s, h: sp.scale.y * s }); }
    }
    sp.userData.ingin = ingin;
  }
  calon.sort((a, b) => a.dk - b.dk); const terpasang = [];
  for (const c of calon) {
    if (terpasang.some((e) => Math.abs(e.x - c.x) < (e.w + c.w) / 2 - 2 && Math.abs(e.y - c.y) < (e.h + c.h) / 2 - 1)) c.sp.userData.ingin = 0;
    else terpasang.push(c);
  }
  for (const sp of LENCANA) { const m = sp.material; m.opacity += (sp.userData.ingin - m.opacity) * Math.min(1, dt * 8); if (m.opacity < 0.01) m.opacity = 0; }
}
function perbaruiLabel(dt) {
  const kp = kamera.position;
  rapikanLencana(dt, kp);
  for (const b of Object.values(BENDA)) {
    const d = Math.hypot(b.pos.x - pemain.position.x, b.pos.z - pemain.position.z), dk = b.papanSprite.position.distanceTo(kp);
    let ingin = fps.aktif ? (b === DUNIA.sasaran && d > 3.5 && d < 13 ? 1 : 0) : d < 5 || (b === DUNIA.sasaran && d < 13) ? 1 : 0;
    if (dk < 2.2) ingin = 0;
    const m = b.papanSprite.material; m.opacity += (ingin - m.opacity) * Math.min(1, dt * 6);
    b.papanSprite.visible = m.opacity > 0.02;
  }
  cincinDekat.visible = !!dekat && dekat !== DUNIA.sasaran;
  if (dekat) cincinDekat.position.set(dekat.pos.x, 0.035, dekat.pos.z);
}
function perbaruiKompas() {
  const s = DUNIA.sasaran;
  if (!s) { $("#kompas-teks").textContent = "Tidak ada sasaran"; cincin.visible = sinar.visible = false; return; }
  cincin.visible = sinar.visible = true;
  cincin.position.set(s.pos.x, 0.03, s.pos.z); sinar.position.set(s.pos.x, 3, s.pos.z);
  const dx = s.pos.x - pemain.position.x, dz = s.pos.z - pemain.position.z;
  const sudutSasaran = Math.atan2(dx, dz), arahKamera = Math.atan2(-Math.sin(kam.yaw), -Math.cos(kam.yaw));
  const beda = sudutSasaran - arahKamera;
  $("#kompas-panah").style.transform = `rotate(${-beda}rad)`;
  $("#kompas-teks").textContent = `${s.papan || s.label} · ${Math.round(Math.hypot(dx, dz))} m`;
}
/** Klik di lantai atau benda: tokoh berjalan sendiri lewat pintu yang benar. */
const bidangLantai = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), titikKlik = new THREE.Vector3(), tetikus = new THREE.Vector2();
function klikPindah(cx, cy) {
  const r = renderer.domElement.getBoundingClientRect();
  tetikus.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  sorot.setFromCamera(tetikus, kamera); sorot.far = 200;
  const kanal = sorot.intersectObjects(CCTV.ubin, false)[0];
  if (kanal && kanal.distance < 16) { bukaCCTV(kanal.object.userData.cam); return; }
  if (!sorot.ray.intersectPlane(bidangLantai, titikKlik)) return;
  // Klik dekat benda: tuju titik interaksinya.
  let tuju = { x: titikKlik.x, z: titikKlik.z }, berhenti = 0.2;
  for (const b of Object.values(BENDA)) if (Math.hypot(b.pos.x - titikKlik.x, b.pos.z - titikKlik.z) < 1.6) { tuju = { x: b.pos.x, z: b.pos.z }; berhenti = 0.5; break; }
  const jalur = hitungJalur(pemain.position, tuju).slice(1);
  if (!jalur.length) return;
  jalurKlik = jalur; jalurKlik.berhenti = berhenti; macet = 0;
  tandaKlik.position.set(tuju.x, 0.04, tuju.z); tandaKlik.visible = true;
}

async function mulaiAksi() {
  if (!dekat || DUNIA.jeda || menahan) return;
  const b = dekat;
  if (b.tahan && insiden() && !selesai(1)) {
    // Tombol pemutus: token diminta saat MULAI ditahan, eksekusi setelah bilah penuh (sama dengan dasbor).
    menahan = { mulai: performance.now(), token: null, b, bunyi: 0 };
    $("#bilah-tahan").hidden = false;
    const t = await loket("POST", "/api/tahan", { layanan_id: KASUS[S.fokus].layanan, tujuan: "isolasi" });
    if (!menahan) return;
    if (!t.ok) { batalTahan(); jelaskan({ tempat: "Posko SOC · Pusat Keputusan", judul: "Server menolak memberi token tahan", isi: ["Hanya Operator yang boleh memutus jaringan. Akun Pengamat ditolak di sini oleh server, bukan oleh tampilan."], hasil: t }); return; }
    menahan.token = t.data.token;
    return;
  }
  DUNIA.jeda = true; jalurKlik = null; tandaKlik.visible = false;
  ({ konsol: () => suara.interaksi(), sakelar: () => suara.sakelar(), brankas: () => suara.segel(), printer: () => suara.cetak(),
    dansat: () => suara.serah(), kurir: () => suara.serah(), genset: () => suara.interaksi(), papan: () => suara.interaksi(), pusat: () => suara.interaksi(),
    rak: () => suara.sakelar(), info: () => suara.interaksi() })[b.id]?.();
  try { await AKSI[b.id](); } finally { if ($("#dialog").hidden) DUNIA.jeda = false; }
}
function batalTahan() { menahan = null; $("#bilah-tahan").hidden = true; $("#bilah-isi").style.width = "0"; }
function loopTahan(sekarang) {
  if (!menahan) return;
  const lama = performance.now() - menahan.mulai;
  $("#bilah-isi").style.width = `${Math.min(100, (lama / TAHAN_MS) * 100)}%`;
  if (sekarang - menahan.bunyi > 90) { menahan.bunyi = sekarang; suara.tahan(Math.min(1, lama / TAHAN_MS)); }
  if (lama >= TAHAN_MS && menahan.token) {
    const { token, b } = menahan; batalTahan();
    DUNIA.jeda = true;
    AKSI[b.id]({ token, lama }).finally(() => { if ($("#dialog").hidden) DUNIA.jeda = false; });
  }
}
function lepasTahan() {
  if (!menahan) return;
  const lama = performance.now() - menahan.mulai;
  if (lama < TAHAN_MS) { batalTahan(); catat(`Tombol dilepas setelah ${(lama / 1000).toFixed(2).replace(".", ",")} detik: tidak ada yang dieksekusi.`); }
}

function hitungJalur(dari, ke) {
  const titik = [[dari.x, dari.z]];
  const rA = ruangDari(dari.x, dari.z), rB = ruangDari(ke.x, ke.z);
  if (rA !== rB) {
    if (rA) titik.push([rA.pintu[0], rA.pintu[1] - rA.masuk * 0.9], [rA.pintu[0], rA.pintu[1] + rA.masuk * 0.9], [rA.pintu[0], 0]);
    else if (dari.x > 21 && !(ke.x > 21)) titik.push([21, 0]);
    if (rB) titik.push([rB.pintu[0], 0], [rB.pintu[0], rB.pintu[1] + rB.masuk * 0.9], [rB.pintu[0], rB.pintu[1] - rB.masuk * 0.9]);
    else if (ke.x > 21 && !(dari.x > 21)) titik.push([21, 0]);
  }
  titik.push([ke.x, ke.z]);
  return titik;
}
const m4Jalur = new THREE.Matrix4(), qDatar = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), satu = new THREE.Vector3(1, 1, 1);
function gambarJalur(sekarang) {
  const s = DUNIA.sasaran;
  if (!s) { titikJalur.count = 0; return; }
  const jalur = hitungJalur(pemain.position, s.pos);
  const geser = (sekarang / 600) % 0.7;     // titik mengalir ke arah sasaran
  let n = 0;
  for (let i = 0; i < jalur.length - 1 && n < 200; i++) {
    const [x1, z1] = jalur[i], [x2, z2] = jalur[i + 1], pjg = Math.hypot(x2 - x1, z2 - z1);
    for (let d = (i === 0 ? 0.9 : 0) + geser; d < pjg && n < 200; d += 0.7) {
      m4Jalur.compose(new THREE.Vector3(x1 + (x2 - x1) * d / pjg, 0.04, z1 + (z2 - z1) * d / pjg), qDatar, satu);
      titikJalur.setMatrixAt(n++, m4Jalur);
    }
  }
  titikJalur.count = n; titikJalur.instanceMatrix.needsUpdate = true;
}
function kedipLed(sekarang) {
  if (sekarang - ledWaktu < 220) return;
  ledWaktu = sekarang;
  const adaSerangan = (!!insiden("ot") && !selesai(1, "ot")) || (!!insiden("ddos") && !selesai(1, "ddos")), nyala = Math.sin(sekarang / 140) > 0;
  ASET_JARINGAN.antena?.userData.suar.material.emissive.setHex(adaSerangan ? (nyala ? 0xff3344 : 0xf2c14e) : 0x3ee08f);
  for (const c of CCTV.model) c.userData.led.emissive.setHex(nyala ? 0xff2a3c : 0x330008);     // LED REC berkedip
  for (const p of ASET_JARINGAN.akses || []) p.userData.led.emissive.setHex(insiden("ot") && !selesai(1, "ot") ? (nyala ? 0xff3344 : 0xf2c14e) : 0x3ee08f);
  const genting = !!insiden("ot") && !selesai(1, "ot");
  for (let i = 0; i < ledRak.count; i++) {
    const r = Math.random();
    ledRak.setColorAt(i, warnaLed.set(r < 0.25 ? 0x0c1a12 : genting ? (r < 0.75 ? 0xff3344 : 0xffb020) : (r < 0.9 ? 0x3ee08f : 0x6aa8ff)));
  }
  ledRak.instanceColor.needsUpdate = true;
}
/** Suasana insiden: lampu putar dan cahaya merah berdenyut, vinyet merah di tepi layar, alarm lembut. */
// Alarm hidup terus selama ada kasus yang belum diputus. OT: merah cepat (nyawa pasien). DDoS: amber sedang.
// Setelah semua diputus: lampu amber tenang sampai kasus ditutup. "Terima peringatan" meredam sirene menjadi ping berkala.
const ALARM = { diterima: new Set() };
function polaAlarm() {
  if (insiden("ot") && !selesai(1, "ot")) return "ot";
  if (insiden("ddos") && !selesai(1, "ddos")) return "ddos";
  return Object.keys(KASUS).some((k) => insiden(k)) ? "tenang" : null;
}
function terimaAlarm() {
  const pola = polaAlarm(); if (pola !== "ot" && pola !== "ddos") return;
  for (const k of Object.keys(KASUS)) if (insiden(k) && !selesai(1, k)) ALARM.diterima.add(insiden(k).id || k);
  catat("Operator menerima peringatan: sirene diredam menjadi ping berkala. Status darurat tetap berlaku sampai jalur diputus.");
  comms("Operator", "Peringatan diterima. Kasus sedang ditangani.");
}
function suasanaInsiden(sekarang) {
  const pola = polaAlarm();
  const belum = Object.keys(KASUS).filter((k) => insiden(k) && !selesai(1, k));
  const redam = belum.length > 0 && belum.every((k) => ALARM.diterima.has(insiden(k).id || k));
  const cepat = pola === "ot" ? 150 : pola === "ddos" ? 330 : 900;
  const denyut = pola ? 0.5 + 0.5 * Math.sin(sekarang / cepat) : 0;
  const warnaL = pola === "ot" ? 0xff2233 : 0xffa020, kuat = pola === "tenang" ? 3 : 14;
  for (const { l, b } of lampuAlarm) {
    l.color.setHex(warnaL); l.intensity = denyut * kuat;
    b.userData.kubah.material.emissive.setHex(warnaL); b.userData.kubah.material.emissiveIntensity = pola ? 0.6 + denyut * (pola === "tenang" ? 0.8 : 3) : 0;
    b.rotation.y = sekarang / (pola === "ot" ? 160 : 300);
  }
  document.body.classList.toggle("genting", pola === "ot" || pola === "ddos");
  document.body.classList.toggle("genting-ddos", pola === "ddos");
  $("#tombol-terima").hidden = !(pola === "ot" || pola === "ddos") || redam;
  const p = pemain.position;
  suara.suasana({ jarakServer: Math.hypot(p.x - 10, p.z + 11), jarakGenset: Math.hypot(p.x - 13, p.z - 10),
    alarm: pola === "ot" || pola === "ddos" ? pola : null, redam, gensetMati: RS.blackout,
    ruang: ruangDari(p.x, p.z)?.id || null, postur: S.tele?.postur?.tingkat || "aman" });
  suara.dengar(p.x, p.z, -Math.sin(kam.yaw), -Math.cos(kam.yaw));
  if (BRANKAS && !BRANKAS.userData.sibuk) BRANKAS.userData.isi.visible = !!bukti("ot") && !S.berkas.bukti;
  if (gensetObj) { const [hijau, kuning, merah] = gensetObj.userData.lampu; merah.material.emissiveIntensity = RS.blackout ? 0.15 : insiden("ot") && !selesai(1, "ot") ? 1 + denyut * 2 : 0.15; kuning.material.emissiveIntensity = insiden("ot") && selesai(1, "ot") ? 1.8 : 0.15; hijau.material.emissiveIntensity = RS.blackout ? 0.05 : 2; }
}

// ------------------------------------------------------------------ Penugasan Tim (peragaan)
// Anggota tim menjalankan langkah lapangan; Operator tetap di posko dan memegang keputusan putus/pulihkan.
// Setiap langkah memanggil loket yang sama dengan gaya "Sendiri". Server belum mengenal peran tim:
// semuanya tercatat atas akun Operator (peta jalan: penugasan tim dan serah terima per giliran jaga).
const BASIS_CEPAT = new URLSearchParams(location.search).has("uji") ? 8 : 1;
let CEPAT_UJI = BASIS_CEPAT;
const ANGGOTA = [
  { id: "bukti", nama: "Petugas Bukti", baju: 0x3a5f8a, pos: [-18.2, -4.4] },
  { id: "ot", nama: "Teknisi OT", baju: 0xd97a1c, pos: [-16.6, -4.4] },
  { id: "jaringan", nama: "Teknisi Jaringan", baju: 0x2f8a83, pos: [-11.4, -4.4] },
  { id: "hubung", nama: "Perwira Penghubung", baju: 0x6a5a8c, pos: [-9.8, -4.4] },
];
const TIM = {};
const TUGAS = [
  { id: "bukti-ot", kasus: "ot", anggota: "bukti", teks: "Paket bukti genset ke kurir", rute: ["brankas", "kurir"],
    syarat: () => (!bukti("ot") ? "bukti belum disegel" : S.bawaan.some((b) => b.kind === "bukti") ? "paket sudah Anda bawa sendiri" : S.berkas.kurir ? "selesai" : null),
    langkah: {
      async brankas(a) {
        if (S.berkas.bukti) return { ok: true, lapor: "paket sudah di tangan" };
        const b = bukti("ot"), r = await loket("POST", `/api/bukti/${encodeURIComponent(b.nomor)}/serahkan`, undefined, true);
        if (!r.ok) return r;
        const blob = await r.data.blob(), sidik = await sha256Hex(await blob.arrayBuffer());
        S.berkas.bukti = { nomor: b.nomor, nomorSegel: `SG-${b.nomor.slice(-3)}-${sidik.slice(0, 4).toUpperCase()}`, sidik, blob, url: URL.createObjectURL(blob), nama: mandiri() ? `PAKET-PERAGAAN-${b.nomor}.txt` : `BUKTI-${b.nomor}.zip` };
      rantai("Brankas Bukti", `paket ${b.nomor} dikeluarkan, SHA-256 ${sidik.slice(0, 12)}…, disegel kantong ${S.berkas.bukti.nomorSegel}`, { tahap: "Bukti keluar brankas", dari: "Brankas Bukti", ke: S.tim ? "Petugas Bukti" : "Operator", cam: "CAM-02" });
        await animasiBrankas(a.tokoh); suara.segel();
        return { ok: true, lapor: `paket ${b.nomor} diambil, SHA-256 ${sidik.slice(0, 12)}…` };
      },
      async kurir(a) { pegang(a?.tokoh, "bukti", false); S.berkas.kurir = true; suara.serah(); rantai("Kurir satuan atasan", `menerima paket dari Petugas Bukti, segel ${S.berkas.bukti.nomorSegel}`, { tahap: "Serah ke kurir", dari: "Petugas Bukti", ke: "Kurir Barang Bukti", cam: "CAM-05" }); if (kotakBuktiKurir) kotakBuktiKurir.visible = true; setTimeout(kurirKeDansat, 400); return { ok: true, lapor: `paket ${S.berkas.bukti.nomor} diserahkan ke kurir satuan atasan (diperagakan)` }; },
    } },
  { id: "fisik-ot", kasus: "ot", anggota: "ot", teks: "Cek fisik genset", rute: ["genset"],
    syarat: () => (!insiden("ot") ? "belum ada insiden" : !selesai(1, "ot") ? "jalur belum diputus" : selesai(4, "ot") ? "selesai" : null),
    langkah: { async genset() {
      const r = await loket("POST", "/api/playbook/langkah", { layanan_id: KASUS.ot.layanan, indeks: 4, selesai: true });
      return r.ok ? { ok: true, lapor: "genset menyala, kendali lokal; langkah 5 tercatat" } : r;
    } } },
  { id: "lapsit-ot", kasus: "ot", anggota: "hubung", teks: "LAPSIT genset ke Dansat", rute: ["printer", "dansat"],
    syarat: () => (!insiden("ot") ? "belum ada insiden" : !selesai(1, "ot") ? "LAPSIT terbit setelah pemutusan" : S.berkas.dansat ? "selesai" : null),
    langkah: {
      async printer(a) {
        if (S.berkas.lapsit) return { ok: true, lapor: "LAPSIT sudah tercetak" };
        const r = await loket("POST", "/api/lapsit", undefined, true);
        if (!r.ok) return r;
        const nama = /filename="([^"]+)"/.exec(r.data.headers.get("Content-Disposition") || "")?.[1] || "LAPSIT.pdf";
        S.berkas.lapsit = { url: URL.createObjectURL(await r.data.blob()), nama };
        await animasiPrinter(a.tokoh);
        return { ok: true, lapor: "LAPSIT tercetak" };
      },
      async dansat(a) { await animasiDansatLapsit(a.tokoh); S.berkas.dansat = true; return { ok: true, lapor: "LAPSIT diterima dan ditandatangani Dansat (diperagakan)" }; },
    } },
  { id: "hemat-ddos", kasus: "ddos", anggota: "jaringan", teks: "Mode hemat portal", rute: ["rak"],
    syarat: () => (!insiden("ddos") ? "belum ada insiden" : !selesai(1, "ddos") ? "banjir belum diblokir" : selesai(2, "ddos") ? "selesai" : null),
    langkah: { async rak() {
      const r = await loket("POST", "/api/soar/jalankan", { layanan_id: KASUS.ddos.layanan, aksi: "mode_hemat" });
      return r.ok ? { ok: true, lapor: "mode hemat aktif, pendaftaran pasien diutamakan; langkah 3 tercatat" } : r;
    } } },
  { id: "info-ddos", kasus: "ddos", anggota: "hubung", teks: "Informasikan pengguna portal", rute: ["info"],
    syarat: () => (!insiden("ddos") ? "belum ada insiden" : selesai(4, "ddos") ? "selesai" : null),
    langkah: { async info() {
      const r = await loket("POST", "/api/playbook/langkah", { layanan_id: KASUS.ddos.layanan, indeks: 4, selesai: true });
      return r.ok ? { ok: true, lapor: "pengumuman terpasang, pasien diarahkan ke loket; langkah 5 tercatat" } : r;
    } } },
];
for (const t of TUGAS) t.status = "Siaga";
const tugasTampil = () => TUGAS.filter((t) => insiden(t.kasus) && !S.tamat[t.kasus]);
function bangunTim() {
  for (const a of ANGGOTA) {
    const t = tokoh(a.baju, 0x2a3222, 0x26303a); t.position.set(a.pos[0], 0, a.pos[1]); t.rotation.y = Math.PI; lencana(t, `TIM · ${a.nama.toUpperCase()}`, "lapangan");
    TIM[a.id] = { ...a, tokoh: t, jalur: null, antre: [], sibuk: false, fase: 0, tugas: null };
  }
  $("#hud-tim").hidden = false;
  gambarTim();
}
function gambarTim() {
  const daftar = tugasTampil(), ul = $("#daftar-tim");
  if (!daftar.length) { ul.replaceChildren(el("li", "redup kecil", "Belum ada tugas lapangan. Mulai latihan dan tahan isolasi dulu.")); return; }
  ul.replaceChildren(...daftar.map((t, i) => {
    const a = TIM[t.anggota], halangan = t.syarat();
    const sibukLain = a.tugas && a.tugas !== t;
    let st = t.status;
    if (t.status === "Siaga" || t.status.startsWith("Ditolak")) st = halangan && halangan !== "selesai" ? `Menunggu: ${halangan}` : sibukLain ? `Menunggu: ${a.nama} sedang bertugas` : t.status;
    if (halangan === "selesai" && a.tugas !== t) st = "Selesai";
    const li = el("li"), tb = el("button", "tombol kecil", `Tugaskan (${i + 1})`);
    tb.type = "button"; tb.disabled = !!(a.tugas || halangan); tb.addEventListener("click", () => tugaskan(i));
    const sp = el("span", "status-tim", st);
    sp.classList.toggle("jalan", a.tugas === t); sp.classList.toggle("beres", st === "Selesai");
    li.append(el("b", null, `${t.teks} · ${KASUS[t.kasus].singkat}`), el("span", "redup kecil", a.nama), sp, tb);
    return li;
  }));
}
function radio(a, teks, ok = true) {
  catat(`Radio · ${a.nama}: ${teks}`);
  const r = $("#radio"); r.replaceChildren(el("b", null, `${a.nama}: `), document.createTextNode(teks));
  r.classList.toggle("tolak", !ok); r.hidden = false;
  clearTimeout(radio.t); radio.t = setTimeout(() => { r.hidden = true; }, 6000);
  suara.radio();
}
function tugaskan(i) {
  const t = tugasTampil()[i]; if (!t) return;
  const a = TIM[t.anggota], halangan = t.syarat();
  if (halangan === "selesai") return;
  if (a.tugas) { radio(a, `masih bertugas: ${a.tugas.teks.toLowerCase()}. Tugas ini menunggu.`, false); return; }
  if (halangan) { radio(a, `belum bisa berangkat: ${halangan}.`, false); return; }
  a.tugas = t; a.antre = [...t.rute]; t.status = "Berangkat";
  berangkat(a); radio(a, `Siap. ${t.teks}.`); gambarTim();
}
function berangkat(a) {
  const id = a.antre[0], p = a.tokoh.position;
  const ke = id ? BENDA[id].pos : new THREE.Vector3(a.pos[0], 0, a.pos[1]);
  a.jalur = hitungJalur(p, ke).slice(1);
  if (id && a.tugas) a.tugas.status = `Menuju ${BENDA[id].papan || BENDA[id].label.split(":")[0]}`;
}
async function tibaTim(a) {
  const id = a.antre.shift();
  if (!id) { a.tokoh.rotation.y = Math.PI; gambarTim(); return; }      // sudah kembali ke pos
  const t = a.tugas;
  a.sibuk = true; t.status = "Bekerja"; gambarTim();
  let h; try { h = await t.langkah[id](a); } catch (e) { h = { ok: false, status: 0, pesan: String(e.message || e) }; }
  a.sibuk = false;
  if (!h.ok) { a.antre = []; t.status = `Ditolak (${h.status})`; a.tugas = null; radio(a, `ditolak ${mandiri() ? "mesin peragaan" : "server"} (${h.status}): ${h.pesan}`, false); }
  else { radio(a, `${h.lapor}.`); if (!a.antre.length) { t.status = "Selesai"; a.tugas = null; } }
  await segarkan(); berangkat(a); gambarTim();
}
function gerakTim(dt) {
  for (const a of Object.values(TIM)) {
    const b = a.tokoh.userData.bagian;
    if (a.tokoh.userData.anim) continue;
    if (!a.jalur || a.sibuk) { for (const k of ["kakiKiri", "kakiKanan", "lenganKiri", "lenganKanan"]) b[k].rotation.x *= 0.85; continue; }
    const p = a.tokoh.position, [tx, tz] = a.jalur[0], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), laju = (adaDarurat() ? 6.2 : 3.6) * CEPAT_UJI * dt;
    const terakhir = a.jalur.length === 1, cukup = terakhir && a.antre.length ? 1.0 : 0.15;   // berhenti selangkah di depan benda
    if (d <= Math.max(cukup, laju)) { a.jalur.shift(); if (!a.jalur.length) { a.jalur = null; tibaTim(a); } continue; }
    p.x += (dx / d) * laju; p.z += (dz / d) * laju;
    a.tokoh.rotation.y = Math.atan2(dx, dz);
    const fl = a.fase; a.fase += dt * 9; const s = Math.sin(a.fase);
    if (Math.floor(fl / Math.PI) !== Math.floor(a.fase / Math.PI)) suara.langkahDi({ x: p.x, z: p.z }, adaDarurat() ? 0.16 : 0.11);
    b.kakiKiri.rotation.x = s * 0.6; b.kakiKanan.rotation.x = -s * 0.6; b.lenganKiri.rotation.x = -s * 0.5; b.lenganKanan.rotation.x = s * 0.5;
  }
}
function aturUlangTim() {
  for (const t of TUGAS) t.status = "Siaga";
  for (const a of Object.values(TIM)) { a.jalur = null; a.antre = []; a.sibuk = false; a.tugas = null; a.tokoh.position.set(a.pos[0], 0, a.pos[1]); a.tokoh.rotation.y = Math.PI; }
  if (S.tim) gambarTim();
}


// ------------------------------------------------------------------ Analis L1/L2/L3: hidup, bergiliran kegiatan, bisa diajak bicara
const ANALIS = [];
function bangunAnalis() {
  const data = [
    { id: "l1", nama: "Analis L1 · Triase", baju: 0x2f6b8a, kursi: [-18.8, -10.45], hadap: Math.PI },
    { id: "l2", nama: "Analis L2 · Penanganan", baju: 0x6b4f8a, kursi: [-9.2, -10.45], hadap: Math.PI },
    { id: "l3", nama: "Analis L3 · Forensik", baju: 0x8a5a2f, kursi: [14.6, -9.6], hadap: Math.PI / 2 },
  ];
  for (const d of data) {
    const t = tokoh(d.baju, 0x2a3242, 0x1d2533); t.position.set(d.kursi[0], 0, d.kursi[1]); t.rotation.y = d.hadap; lencana(t, `ANALIS POSKO · ${d.id.toUpperCase()}`);
    if (d.id === "l3") { pasang(mejaKerja(1.4, layarGrafik.bahan, 1), 15.6, 0, -9.6, -Math.PI / 2); tabrak(15.6, -9.6, 1.2, 1.4); pasang(kursi(), 14.6, 0, -9.6, -Math.PI / 2); }
    const a = { ...d, tokoh: t, kegiatan: "duduk", ganti: performance.now() + 4000 + Math.random() * 6000, gelembung: null, sampai: 0 };
    duduk(a, true); ANALIS.push(a);
    benda(d.id, d.kursi[0] + (d.id === "l3" ? -1.1 : 0), d.kursi[1] + (d.id === "l3" ? 0 : 1.6), `${d.nama}: ajak bicara`, { papan: d.nama.toUpperCase(), tinggiPapan: 2.9 });
  }
}
function duduk(a, ya) {
  const b = a.tokoh.userData.bagian;
  if (a.kursi && a.duduk !== ya) suara.kursi?.({ x: a.tokoh.position.x, z: a.tokoh.position.z });
  a.duduk = ya;
  b.kakiKiri.rotation.x = b.kakiKanan.rotation.x = ya ? -1.45 : 0;
  a.tokoh.position.y = ya ? -0.32 : 0;
}
function bicara(a, teks, ms = 4500) {
  if (!a.gelembung) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 128;
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    a.gelembung = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); a.gelembung.scale.set(2.6, 0.65, 1); a.gelembung.renderOrder = 20;
    a.gelembung.userData.c = c; scene.add(a.gelembung);
  }
  const c = a.gelembung.userData.c, k = c.getContext("2d");
  // Kartu gelap redup (tidak menyilaukan di ruang gelap), bingkai sian lembut, teks putih hangat.
  k.clearRect(0, 0, 512, 128); k.fillStyle = "rgba(14,23,38,.92)"; k.beginPath(); k.roundRect(4, 4, 504, 100, 18); k.fill();
  k.strokeStyle = "rgba(94,234,212,.7)"; k.lineWidth = 3; k.stroke();
  k.fillStyle = "rgba(14,23,38,.92)"; k.beginPath(); k.moveTo(240, 104); k.lineTo(256, 126); k.lineTo(272, 104); k.fill();
  k.fillStyle = "#e2e8f0"; k.font = "500 25px system-ui, sans-serif"; k.textAlign = "center";
  const kata = teks.split(" "), baris = [""]; for (const w of kata) { if ((baris.at(-1) + " " + w).length > 34) baris.push(w); else baris[baris.length - 1] += (baris.at(-1) ? " " : "") + w; }
  baris.slice(0, 2).forEach((t, i) => k.fillText(t, 256, baris.length > 1 ? 42 + i * 34 : 60));
  a.gelembung.material.map.needsUpdate = true; a.gelembung.visible = true; a.sampai = performance.now() + ms;
  if (Math.hypot(a.tokoh.position.x - pemain.position.x, a.tokoh.position.z - pemain.position.z) < 14) comms(a.nama, teks);
}
/** Bilah komunikasi taktis di bawah layar: tidak memotong permainan. */
function comms(siapa, teks) {
  const ul = $("#comms"), li = el("li");
  li.append(el("b", null, `${siapa}: `), document.createTextNode(teks)); ul.append(li);
  while (ul.childElementCount > 4) ul.firstChild.remove();
  setTimeout(() => li.classList.add("pudar"), 7000); setTimeout(() => li.remove(), 8000);
}
let posturLama = "aman";
function hidupkanAnalis(sekarang) {
  const p = pemain.position, postur = S.tele?.postur?.tingkat || "aman";
  if (Math.random() < DT * 0.04 && Math.hypot(p.x + 14, p.z + 9) < 12) suara.telepon({ x: -12.7, z: -11.2 });   // telepon posko sesekali berdering
  if (Math.random() < DT / 16 && ruangDari(p.x, p.z)?.id === "posko") suara.obrolanRadio({ x: -20, z: -6.5 });    // radio jaga di meja konsol
  if (postur === "kritis" && posturLama !== "kritis") {
    ANALIS.forEach((a, i) => setTimeout(() => { duduk(a, false); a.kegiatan = "siaga"; a.ganti = performance.now() + 9000;
      bicara(a, ["Peringatan KRITIS masuk, saya triase!", "Siap, data kasus saya siapkan.", "Brankas siap menerima bukti."][i]); suara.bip(); }, i * 500));
  }
  posturLama = postur;
  for (const a of ANALIS) {
    const t = a.tokoh, b = t.userData.bagian, f = sekarang / 1000 + t.userData.fase;
    if (a.rute) { jalanAnalis(a, sekarang); continue; }
    const tugasJalan = { l1: [[-18.8, -9.7], [-16.7, -9.7], [-16.7, -13.3], [-15.2, -13.6]], l2: [[-9.2, -9.7], [-11.3, -9.7], [-12.9, -9.4]], l3: [[16.4, -10.4]] }[a.id];
    const perlu = a.id === "l2" ? Object.keys(KASUS).some((k) => insiden(k) && !selesai(1, k)) : a.id === "l3" ? Object.keys(KASUS).some((k) => bukti(k) && !a.dicek?.has(bukti(k).nomor)) : Math.random() < 0.3;
    if (sekarang > a.ganti && perlu && !a.sudahJalan) {
      if (a.id === "l3") { a.dicek = a.dicek || new Set(); Object.keys(KASUS).forEach((k) => bukti(k) && a.dicek.add(bukti(k).nomor)); }
      duduk(a, false); a.rute = [...tugasJalan]; a.balik = [...tugasJalan].reverse().slice(1).concat([a.kursi]); a.sudahJalan = a.id === "l2";
      bicara(a, { l1: "Anomali baru, saya cek di layar utama.", l2: "Playbook siap. Isolasi menunggu keputusan Operator.", l3: "Saya cek Brankas: segel bukti baru." }[a.id]);
      continue;
    }
    if (a.id === "l2" && !Object.keys(KASUS).some((k) => insiden(k) && !selesai(1, k))) a.sudahJalan = false;
    if (sekarang > a.ganti) {
      a.kegiatan = ["duduk", "duduk", "berdiri", "menunjuk"][Math.floor(Math.random() * 4)];
      duduk(a, a.kegiatan === "duduk"); a.ganti = sekarang + 6000 + Math.random() * 9000;
      if (a.kegiatan !== "duduk" && Math.random() < 0.5 && Math.hypot(t.position.x - p.x, t.position.z - p.z) < 9) bicara(a, kalimatAnalis(a));
    }
    const dekat = Math.hypot(t.position.x - p.x, t.position.z - p.z) < 3.2;
    // Menoleh ke Operator saat didekati; selain itu mengetik atau mengamati layar dinding.
    const arahP = Math.atan2(p.x - t.position.x, p.z - t.position.z) - t.rotation.y;
    const ingin = dekat ? Math.max(-1.1, Math.min(1.1, Math.atan2(Math.sin(arahP), Math.cos(arahP)))) : Math.sin(f * 0.4) * 0.25;
    b.kepala.rotation.y += (ingin - b.kepala.rotation.y) * 0.08;
    if (a.duduk) { b.lenganKiri.rotation.x = -1.2 + Math.sin(f * 14) * 0.07; b.lenganKanan.rotation.x = -1.2 + Math.cos(f * 13) * 0.07; if (Math.random() < DT * 1.1) suara.ketikDi({ x: t.position.x, z: t.position.z }); }
    else if (a.kegiatan === "menunjuk") { b.lenganKanan.rotation.x = -1.6; b.lenganKiri.rotation.x *= 0.9; }
    else { b.lenganKanan.rotation.x *= 0.9; b.lenganKiri.rotation.x *= 0.9; }
    if (a.gelembung) { a.gelembung.position.set(t.position.x, t.position.y + 2.75, t.position.z); if (sekarang > a.sampai) a.gelembung.visible = false; }
  }
}
function jalanAnalis(a, sekarang) {
  const t = a.tokoh, p = t.position, [tx, tz] = a.rute[0], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (d < 0.08) {
    a.rute.shift();
    if (!a.rute.length) {
      if (a.balik) { const jd = adaDarurat() ? 1500 : 3500; a.rute = null; a.kegiatan = "menunjuk"; a.ganti = sekarang + jd; setTimeout(() => { a.rute = a.balik; a.balik = null; }, jd); }
      else { a.rute = null; t.position.set(a.kursi[0], 0, a.kursi[1]); t.rotation.y = a.hadap; duduk(a, true); a.kegiatan = "duduk"; a.ganti = sekarang + 8000; }
    }
    return;
  }
  const l = Math.min(d, (adaDarurat() ? 5.2 : 2.4) * DT); p.x += (dx / d) * l; p.z += (dz / d) * l; t.rotation.y = Math.atan2(dx, dz);
  const b = t.userData.bagian, sn = Math.sin(sekarang / 130); b.kakiKiri.rotation.x = sn * 0.55; b.kakiKanan.rotation.x = -sn * 0.55; b.lenganKiri.rotation.x = -sn * 0.4; b.lenganKanan.rotation.x = sn * 0.4;
  if (a.gelembung) a.gelembung.position.set(p.x, 2.75, p.z);
}
function kalimatAnalis(a) {
  const ins = Object.keys(KASUS).filter((k) => insiden(k));
  if (a.id === "l1") return ins.length ? `${ins.length} kasus aktif. Peringatan baru saya urutkan.` : "Antrean peringatan bersih, pantau terus.";
  if (a.id === "l2") return ins.some((k) => !selesai(1, k)) ? "Ada kasus belum diputus. Keputusan di Anda." : ins.length ? "Pemutusan beres, tinggal pemulihan." : "Playbook siap dipakai.";
  return Object.keys(KASUS).some((k) => bukti(k)) ? "Sidik jari bukti saya awasi sampai pemulihan." : "Brankas kosong. Bagus.";
}
async function bicaraAnalis(id) {
  const a = ANALIS.find((x) => x.id === id);
  bicara(a, "Siap, ada yang bisa saya bantu?", 2500);
  const pilihan = {
    l1: [{ teks: "Kerjakan misi triase SIEM (5 alarm)", aksi: () => bukaMisi() },
         { teks: "Ringkasan peringatan terbaru", aksi: () => { const d = (S.log || []).slice(0, 5); jelaskan({ tempat: a.nama, judul: "Ringkasan triase", isi: d.length ? d.map((x) => `${x.waktu?.slice(11, 19) || ""} [${x.tingkat}] ${x.pesan}`) : ["Belum ada peringatan."], analogi: "L1 seperti petugas IGD bagian triase: memilah mana yang harus segera ditangani dokter." }); } },
         { teks: "Apa tugasmu?", aksi: () => jelaskan({ tempat: a.nama, judul: "Analis L1: triase", isi: ["Saya memantau peringatan, membuang yang palsu, dan menaikkan yang nyata ke Operator. Saya tidak memutus jaringan."] }) }],
    l2: [{ teks: "Rekomendasi untuk kasus fokus", aksi: () => { const k = S.fokus, ins = insiden(k);
          jelaskan({ tempat: a.nama, judul: `Rekomendasi · ${KASUS[k].singkat}`, isi: [!ins ? "Belum ada insiden di kasus ini." : !selesai(1, k) ? "Tahan EKSEKUSI ISOLASI di Pusat Keputusan atau dari kursi Operator. Server menyegel bukti dulu, baru memutus." : "Pemutusan sudah. Selesaikan langkah lapangan (atau tugaskan tim), lalu pulihkan setelah sidik jari cocok."] }); } },
         { teks: "Tolong jalankan isolasi untuk saya", aksi: () => { const r = loket("GET", "/api/telemetri"); jelaskan({ tempat: a.nama, judul: "Tidak bisa, dan memang tidak boleh", isi: ["Keputusan memutus hanya di tangan Operator lewat tombol yang ditahan; server memeriksa token tahan dan peran setiap permintaan. Saya siapkan datanya, Anda yang memutuskan."] }); return r; } }],
    l3: [{ teks: "Periksa rantai log audit", aksi: async () => { const r = await loket("GET", "/api/audit/verifikasi");
          jelaskan({ tempat: a.nama, judul: r.ok ? (r.data.utuh ? "Rantai audit UTUH" : "Rantai audit RUSAK") : "Pemeriksaan ditolak", isi: [r.ok ? `${r.data.pesan} · ${r.data.jumlah} entri.` : "Baca alasan server di bawah."], hasil: r }); } },
         { teks: "Daftar bukti tersegel", aksi: async () => { const r = await loket("GET", "/api/bukti");
          jelaskan({ tempat: a.nama, judul: "Buku rantai bukti", isi: r.ok ? ((r.data.entri || []).map((e) => `${e.nomor || e.detail?.nomor || "-"} · SHA-256 ${(e.sha256 || e.detail?.sha256 || "").slice(0, 24)}…`).slice(0, 6).concat(["Setiap amplop dicocokkan ulang sebelum pemulihan."])) : [], hasil: r }); } }],
  }[id];
  jelaskan({ tempat: "Posko SOC", judul: a.nama, isi: [{ l1: "Saya memilah peringatan.", l2: "Saya menyiapkan langkah penanganan.", l3: "Saya menjaga bukti dan log audit." }[id]], pilihan });
}
AKSI.l1 = () => bicaraAnalis("l1"); AKSI.l2 = () => bicaraAnalis("l2"); AKSI.l3 = () => bicaraAnalis("l3");

// ------------------------------------------------------------------ Misi triase SIEM (latihan defensif, data sintetis)
const MISI = { i: 0, putusan: {}, benar: 0, salah: 0, selidik: {} };
const ALARM_SIEM = [
  { jam: "14:47:10", tingkat: "kritis", label: "ERROR", sumber: "SSHD", ringkas: "Accepted password for www-data from 203.0.113.42", ip: "203.0.113.42",
    rinci: ["Connection from 203.0.113.42 port 58823 on 192.0.2.10 port 22", "Failed password for root from 203.0.113.42 (2 kali)", "Accepted password for www-data from 203.0.113.42", "! www-data adalah akun layanan: login interaktif semestinya mustahil"],
    benar: "eskalasi", alasan: "Akun layanan login interaktif dari alamat asing, lalu ada proses tak dikenal dengan koneksi keluar ke alamat yang sama. Ini insiden: naikkan ke Operator. Bukti (memori, log) diamankan dulu, baru isolasi.",
    saran: [["grep 203.0.113.42 /var/log/auth.log", "menyaring semua login dari alamat mencurigakan"], ["ps aux", "mencari proses yang tidak semestinya berjalan"], ["ss -tulnp", "memeriksa koneksi aktif keluar"]],
    keluaran: { "grep 203.0.113.42 /var/log/auth.log": ["sshd[2847]: Failed password for root from 203.0.113.42 port 58823", "sshd[2847]: Failed password for root from 203.0.113.42 port 58823", "sshd[2847]: Accepted password for www-data from 203.0.113.42 port 58823"],
      "ps aux": ["USER      PID  COMMAND", "root        1  systemd --system", "root     1042  sshd -D", "www-data 1801  apache2 -k start", "root     2851  python3 (koneksi keluar ke 203.0.113.42:4444)  <- TIDAK DIKENAL", "root     2853  /tmp/skrip_asing.sh  <- TIDAK DIKENAL"],
      "ss -tulnp": ["Netid State  Local                 Peer", "tcp   LISTEN 0.0.0.0:22            0.0.0.0:*   sshd", "tcp   LISTEN 0.0.0.0:443           0.0.0.0:*   apache2", "tcp   ESTAB  192.0.2.10:51544      203.0.113.42:4444   python3  <- KONEKSI KELUAR"] } },
  { jam: "11:00:00", tingkat: "info", label: "INFO", sumber: "CRON", ringkas: "(root) CMD: /usr/local/bin/cadangan-harian.sh", ip: "-",
    rinci: ["Tugas terjadwal root menjalankan skrip pencadangan harian", "Durasi 4 menit, selesai tanpa galat"],
    benar: "abaikan", alasan: "Tugas terjadwal yang terdokumentasi di SOP pencadangan. Positif palsu: tutup dengan catatan.",
    saran: [["crontab -l", "memastikan tugas ini memang terjadwal resmi"]],
    keluaran: { "crontab -l": ["# Pencadangan harian (SOP-CAD-01, disetujui Kasi Siber)", "0 11 * * * /usr/local/bin/cadangan-harian.sh"] } },
  { jam: "09:00:04", tingkat: "sedang", label: "WARN", sumber: "SSHD", ringkas: "Failed password for root from 198.51.100.77 (14 kali dalam 16 detik)", ip: "198.51.100.77",
    rinci: ["14 percobaan sandi root gagal dalam 16 detik", "Tidak ada login yang berhasil dari alamat ini"],
    benar: "blokir", alasan: "Tebak sandi yang semuanya gagal. Tidak ada yang masuk, jadi tidak perlu isolasi server; cukup blokir alamat di perimeter dan pantau.",
    saran: [["grep 198.51.100.77 /var/log/auth.log", "memastikan semua percobaan gagal"], ["last", "memastikan tidak ada login berhasil"]],
    keluaran: { "grep 198.51.100.77 /var/log/auth.log": ["sshd[3121]: Failed password for root from 198.51.100.77 (x14)", "(tidak ada baris Accepted)"], "last": ["admin    pts/0  192.0.2.12   Sel 08:02  masih masuk", "operator pts/1  192.0.2.21   Sel 07:30 - 08:45", "(tidak ada sesi dari 198.51.100.77)"] } },
  { jam: "08:30:04", tingkat: "info", label: "INFO", sumber: "APACHE", ringkas: "192.0.2.45 GET /aset/utama.css 200", ip: "192.0.2.45",
    rinci: ["Permintaan berkas gaya halaman dari komputer kantor", "Kode 200, ukuran wajar"],
    benar: "abaikan", alasan: "Lalu lintas web biasa dari jaringan kantor. Positif palsu.", saran: [], keluaran: {} },
  { jam: "08:02:11", tingkat: "tinggi", label: "WARN", sumber: "MODBUS", ringkas: "Tulis register dari 192.0.2.183 ke 192.0.2.120:502 di luar jadwal", ip: "192.0.2.183",
    rinci: ["Fungsi 6 (tulis register) ke pengendali genset", "Tidak ada jadwal pemeliharaan hari ini"],
    benar: "eskalasi", alasan: "Perintah tulis ke pengendali genset di luar jadwal, dari workstation teknisi yang login jarak jauh dari alamat asing. Pola Sabotase OT: naikkan ke Operator. Jangan matikan genset; yang diputus jalurnya.",
    saran: [["grep 192.0.2.183 /var/log/modbus.log", "melihat perintah apa yang dikirim"], ["last teknisi_fasilitas", "melihat dari mana akun teknisi masuk"]],
    keluaran: { "grep 192.0.2.183 /var/log/modbus.log": ["22:14:02 192.0.2.183 -> 192.0.2.120:502 fungsi 6 register 40012 (jadwal_start)", "22:14:05 192.0.2.183 -> 192.0.2.120:502 fungsi 6 register 40013"], "last teknisi_fasilitas": ["teknisi_fasilitas  rdp  203.0.113.45  Sel 22:09  masih masuk  <- ALAMAT ASING"] } },
];
function bukaMisi() {
  $("#siem").hidden = false; DUNIA.jeda = true; gambarMisi(); suara.interaksi();
  setTimeout(() => $("#siem-masukan").focus(), 0);
}
function tutupMisi() { $("#siem").hidden = true; DUNIA.jeda = false; document.activeElement?.blur(); }
function gambarMisi() {
  $("#siem-skor").textContent = `BENAR ${MISI.benar} · SALAH ${MISI.salah} · ALARM ${Object.keys(MISI.putusan).length}/${ALARM_SIEM.length}`;
  $("#siem-umpan").replaceChildren(...ALARM_SIEM.map((a, i) => {
    const li = el("li", `${a.tingkat}${i === MISI.i ? " pilih" : ""}${MISI.putusan[i] ? " selesai" : ""}`);
    li.append(el("span", "waktu", a.jam), el("b", null, `[${a.label}] ${a.sumber}: `), document.createTextNode(a.ringkas));
    li.addEventListener("click", () => { MISI.i = i; $("#siem-terminal").textContent = ""; gambarMisi(); }); return li;
  }));
  const a = ALARM_SIEM[MISI.i], p = MISI.putusan[MISI.i];
  $("#siem-judul").textContent = `${a.jam} · ${a.sumber}`; $("#siem-ip").textContent = a.ip;
  $("#siem-rinci").textContent = a.rinci.join("\n");
  $("#siem-saran").replaceChildren(...(a.saran.length ? a.saran.map(([c, r]) => { const li = el("li"); const b = el("code", null, c); b.addEventListener("click", () => { $("#siem-masukan").value = c; $("#siem-masukan").focus(); }); li.append(b, el("span", "redup", ` · ${r}`)); return li; }) : [el("li", "redup", "Tidak perlu penyelidikan lanjutan.")]));
  $("#siem-hasil").textContent = p ? `${p.ok ? "BENAR" : "KURANG TEPAT"}: ${a.alasan}` : "";
  $("#siem-hasil").className = p ? (p.ok ? "ok" : "tolak") : "";
  for (const b of document.querySelectorAll("#siem-putusan button")) b.disabled = !!p;
}
function putusMisi(pilihan) {
  const a = ALARM_SIEM[MISI.i]; if (MISI.putusan[MISI.i]) return;
  const ok = pilihan === a.benar; MISI.putusan[MISI.i] = { pilihan, ok };
  ok ? MISI.benar++ : MISI.salah++;
  if (ok) { S.poin = (S.poin || 0) + 15; catatPoin(); kilatPoin(); } else suara.tolak();
  if (ok && a.saran.length && !MISI.selidik[MISI.i]) comms("Analis L1", "Putusannya tepat, tapi lain kali selidiki dulu dengan perintah yang disarankan.");
  catat(`Misi SIEM: alarm ${a.jam} ${a.sumber} diputuskan ${pilihan.toUpperCase()} (${ok ? "benar" : "kurang tepat"}).`);
  if (Object.keys(MISI.putusan).length === ALARM_SIEM.length) comms("Analis L1", `Misi triase selesai: ${MISI.benar} benar dari ${ALARM_SIEM.length}.`);
  else MISI.i = ALARM_SIEM.findIndex((_, i) => !MISI.putusan[i]);
  $("#siem-terminal").textContent = ""; gambarMisi();
}
function jalankanMisi(baris) {
  const a = ALARM_SIEM[MISI.i], o = $("#siem-terminal"), c = baris.trim();
  o.textContent += `analis@posko:~$ ${c}\n`;
  if (c === "bantuan") o.textContent += `Perintah tersedia untuk alarm ini: ${Object.keys(a.keluaran).join(" · ") || "(tidak ada)"}\n`;
  else if (c === "bersihkan") o.textContent = "";
  else if (a.keluaran[c]) { o.textContent += a.keluaran[c].join("\n") + "\n"; MISI.selidik[MISI.i] = true; suara.ketik(); }
  else if (c) o.textContent += "Perintah tidak tersedia di misi ini (keluaran sintetis). Ketik bantuan.\n";
  o.scrollTop = o.scrollHeight;
}
function pasangMisi() {
  $("#siem-tutup").addEventListener("click", tutupMisi);
  $("#siem-form").addEventListener("submit", (e) => { e.preventDefault(); const i = $("#siem-masukan"); jalankanMisi(i.value); i.value = ""; });
  for (const b of document.querySelectorAll("#siem-putusan button")) b.addEventListener("click", () => putusMisi(b.dataset.p));
}

// ------------------------------------------------------------------ Kursi Operator dan Dasbor Operator
const DUDUK = { aktif: false, tahan: null, otomasi: false };
AKSI.kursi = () => { duduki(); };
function duduki() {
  DUDUK.aktif = true; DUDUK.asal = pemain.position.clone();
  pemain.position.set(-14, -0.32, -10.4); pemain.rotation.y = Math.PI; duduk({ tokoh: pemain }, true); suara.kursi?.({ x: -14, z: -10.45 });
  kam.yawT = 0; kam.pitchT = 0.35; kam.jarakT = 3.2;
  $("#dasbor-op").hidden = false; DUNIA.jeda = true; gambarDasbor(); suara.interaksi();
  $("#dop-sumber").textContent = mandiri() ? "PERAGAAN · mesin di peramban" : "DATA SERVER · loket yang sama dengan dasbor";
  $("#dop-sumber").classList.toggle("peragaan", mandiri());
  $("#dop-asli").disabled = mandiri(); $("#dop-asli").title = mandiri() ? "Dasbor asli butuh server Nusantara Shield (Mode Server)" : "";
  $("#dop-otomasi").disabled = !S.tim;
  $("#dop-otomasi-ket").textContent = S.tim ? "Bila aktif, tugas lapangan yang syaratnya terpenuhi langsung ditugaskan ke anggota tim yang bebas." : "Pilih gaya Penugasan Tim di layar masuk untuk memakai otomasi tim.";
}
function berdiri() {
  DUDUK.aktif = false; $("#dasbor-op").hidden = true; DUNIA.jeda = false;
  duduk({ tokoh: pemain }, false); pemain.position.set(-14, 0, -9.3); suara.kursi?.({ x: -14, z: -10.45 });
  kam.pitchT = 0.58; kam.jarakT = 8.5; document.activeElement?.blur();
}
function gambarDasbor() {
  if ($("#dasbor-op").hidden) return;
  const p = S.tele?.postur?.tingkat || "–", ep = $("#dop-postur"); ep.textContent = p.toUpperCase(); ep.className = `lencana ${p}`;
  $("#dop-layanan").replaceChildren(...(S.tele?.layanan || []).map((l) => {
    const k = Object.keys(KASUS).find((x) => KASUS[x].layanan === l.id), ins = l.insiden, iso = ins && k && selesai(1, k);
    const li = el("li", `${ins ? (iso ? "isolasi" : "kritis") : ""}${k === S.fokus ? " fokus" : ""}`, `${l.singkat || l.nama}: ${ins ? (iso ? "TERISOLASI" : "INSIDEN") : "normal"}`);
    if (k) li.addEventListener("click", () => { aturFokus(k); gambarDasbor(); });
    return li;
  }));
  const k = S.fokus, ins = insiden(k);
  $("#dop-kasus").textContent = ins ? `${KASUS[k].singkat} · ${ins.judul}` : `${KASUS[k].singkat}: tidak ada insiden (mulai di konsol latihan)`;
  $("#dop-langkah").replaceChildren(...(ins?.langkah || []).map((t, i) => el("li", ins.langkah_selesai[i] ? "ok" : "", t.split(":")[0])));
  $("#dop-isolasi").disabled = !ins || selesai(1, k); $("#dop-pulih").disabled = !ins || !selesai(1, k);
  $("#dop-bukti").replaceChildren(...Object.keys(KASUS).filter((x) => bukti(x)).map((x) => el("li", null, `${bukti(x).nomor} · ${bukti(x).sha256.slice(0, 20)}…`)));
  if (!$("#dop-bukti").childElementCount) $("#dop-bukti").append(el("li", "redup", "belum ada"));
  $("#dop-peristiwa").replaceChildren(...(S.log || []).slice(0, 14).map((x) => { const li = el("li", x.tingkat); li.append(el("span", "waktu", (x.waktu || "").slice(11, 19)), document.createTextNode(x.pesan)); return li; }));
}
function pasangDasbor() {
  $("#dop-berdiri").addEventListener("click", berdiri);
  $("#dop-asli").addEventListener("click", () => { if (!mandiri()) window.open("/", "_blank", "noopener"); });
  $("#dop-otomasi").addEventListener("change", (e) => { DUDUK.otomasi = e.target.checked; catat(DUDUK.otomasi ? "Otomasi tim aktif dari Dasbor Operator." : "Otomasi tim dimatikan."); });
  $("#dop-pulih").addEventListener("click", async () => { await AKSI.pusat(); gambarDasbor(); });
  $("#dop-lapsit").addEventListener("click", async () => { const r = await loket("POST", "/api/lapsit", undefined, true);
    if (r.ok) { const u = URL.createObjectURL(await r.data.blob()); window.open(u, "_blank"); suara.cetak(); } else jelaskan({ tempat: "Dasbor Operator", judul: "LAPSIT ditolak", hasil: r }); });
  const tb = $("#dop-isolasi");
  tb.addEventListener("pointerdown", async () => {
    if (tb.disabled) return;
    DUDUK.tahan = { mulai: performance.now(), token: null };
    const t = await loket("POST", "/api/tahan", { layanan_id: KASUS[S.fokus].layanan, tujuan: "isolasi" });
    if (DUDUK.tahan) DUDUK.tahan.token = t.ok ? t.data.token : null;
    if (!t.ok) { DUDUK.tahan = null; jelaskan({ tempat: "Dasbor Operator", judul: "Token tahan ditolak", hasil: t }); }
  });
  const lepas = async () => {
    const h = DUDUK.tahan; DUDUK.tahan = null; $("#dop-tahan-isi").style.width = "0";
    if (!h) return;
    const lama = performance.now() - h.mulai;
    if (lama < TAHAN_MS || !h.token) { catat(`Tombol isolasi di dasbor dilepas setelah ${(lama / 1000).toFixed(2).replace(".", ",")} detik: tidak ada yang dieksekusi.`); suara.tolak(); return; }
    await AKSI.pusat({ token: h.token, lama }); gambarDasbor();
  };
  tb.addEventListener("pointerup", lepas); tb.addEventListener("pointerleave", lepas);
}
function loopDasbor() {
  if (DUDUK.tahan) { const f = Math.min(1, (performance.now() - DUDUK.tahan.mulai) / TAHAN_MS); $("#dop-tahan-isi").style.width = `${f * 100}%`; if (Math.random() < 0.3) suara.tahan(f); }
  if (DUDUK.otomasi && S.tim && performance.now() - (DUDUK.cek || 0) > 1200) {
    DUDUK.cek = performance.now();
    tugasTampil().forEach((t, i) => { const a = TIM[t.anggota]; if (!a.tugas && !t.syarat()) tugaskan(i); });
  }
}

// ------------------------------------------------------------------ Mode Komando: pandangan atas, penanda status, kartu status, bilah KPI
const KOMANDO = { aktif: false, penanda: [] };
const ZONA = [
  { id: "posko", nama: "Posko SOC", x: -14, z: -9, status: () => ({ t: `Postur ${(S.tele?.postur?.tingkat || "-").toUpperCase()}`, w: S.tele?.postur?.tingkat }) },
  { id: "jaringan", nama: "Ruang Jaringan", x: 0, z: -7.5, status: () => (insiden("ddos") ? (selesai(1, "ddos") ? { t: "Banjir diblokir", w: "waspada" } : { t: "BANJIR TRAFIK", w: "kritis" }) : { t: "Trafik normal", w: "aman" }) },
  { id: "server", nama: "Ruang Server", x: 12, z: -8, status: () => { const n = Object.keys(KASUS).filter((k) => bukti(k)).length; return { t: n ? `${n} bukti di Brankas` : "Brankas kosong", w: n ? "waspada" : "aman" }; } },
  { id: "genset", nama: "Ruang Genset", x: 12, z: 8, status: () => (insiden("ot") ? (selesai(1, "ot") ? { t: "Kendali lokal, menyala", w: "waspada" } : { t: "PERINTAH ASING", w: "kritis" }) : { t: "Menyala normal", w: "aman" }) },
  { id: "dansat", nama: "Ruang Dansat", x: -12, z: 8, status: () => ({ t: S.berkas.dansat ? "LAPSIT ditandatangani" : "Menunggu laporan", w: S.berkas.dansat ? "aman" : "netral" }) },
  { id: "gerbang", nama: "Gerbang dan jalan", x: 29, z: -1.5, status: () => (KONVOI.ditahan ? { t: `Ditahan di ${KONVOI.ditahan}`, w: "kritis" } : KONVOI.aktif ? { t: "Kurir di jalan", w: "waspada" } : KURIR.tahap ? { t: KURIR.tahap === "ke-truk" ? "Kurir ke kendaraan" : "Kurir lapor Dansat", w: "waspada" } : { t: S.berkas.kurir ? "Kurir berangkat" : "Kurir siaga", w: "netral" }) },
  { id: "markas", nama: "Markas Satuan Atas", x: 40, z: 8, status: () => (S.berkas.diverifikasi ? { t: "Bukti diterima utuh", w: "aman" } : S.berkas.diMarkas ? { t: "Paket tiba, belum diverifikasi", w: "waspada" } : { t: "Menunggu paket", w: "netral" }) },
];
const WARNA_W = { aman: "#3ee08f", waspada: "#f2c14e", kritis: "#ff5d6c", netral: "#93a4bd" };
function bangunPenanda() {
  for (const z of ZONA) {
    const c = document.createElement("canvas"); c.width = 512; c.height = 160;
    const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, transparent: true })); sp.scale.set(5.2, 1.6, 1); sp.renderOrder = 15;
    sp.position.set(z.x, 4.4, z.z); sp.visible = false; sp.userData = { zona: z, c, terakhir: "" }; scene.add(sp); KOMANDO.penanda.push(sp);
  }
}
function gambarPenanda() {
  for (const sp of KOMANDO.penanda) {
    sp.visible = KOMANDO.aktif; if (!KOMANDO.aktif) continue;
    const st = sp.userData.zona.status(), kunci = st.t + st.w; if (kunci === sp.userData.terakhir) continue; sp.userData.terakhir = kunci;
    const k = sp.userData.c.getContext("2d"), w = WARNA_W[st.w] || WARNA_W.netral;
    k.clearRect(0, 0, 512, 160); k.fillStyle = "rgba(8,14,26,.92)"; k.beginPath(); k.roundRect(4, 4, 504, 120, 20); k.fill();
    k.strokeStyle = w; k.lineWidth = 6; k.stroke(); k.fillStyle = w; k.beginPath(); k.moveTo(236, 124); k.lineTo(256, 156); k.lineTo(276, 124); k.fill();
    k.fillStyle = "#e6edf7"; k.font = "700 34px system-ui, sans-serif"; k.textAlign = "center"; k.fillText(sp.userData.zona.nama, 256, 52);
    k.fillStyle = w; k.font = "600 30px system-ui, sans-serif"; k.fillText(st.t, 256, 98);
    sp.material.map.needsUpdate = true;
  }
}
function alihKomando() {
  KOMANDO.aktif = !KOMANDO.aktif;
  if (KOMANDO.aktif && fps.aktif) alihKamera();
  $("#tombol-komando").textContent = KOMANDO.aktif ? "Komando: aktif (K)" : "Komando (K)";
  document.body.classList.toggle("mode-komando", KOMANDO.aktif); $("#kartu-status").hidden = true;
  suara.bip(); gambarPenanda();
}
function kameraKomando() {
  kam.yaw += (0.62 - kam.yaw) * 0.06; kam.yawT = kam.yaw;
  const pusat = new THREE.Vector3(9, 0, -0.5), d = 46, pt = 0.92;
  const ingin = new THREE.Vector3(pusat.x + Math.sin(kam.yaw) * Math.cos(pt) * d, Math.sin(pt) * d, pusat.z + Math.cos(kam.yaw) * Math.cos(pt) * d);
  kamera.position.lerp(ingin, 0.08); kamera.lookAt(pusat);
}
function klikKomando(cx, cy) {
  const r = renderer.domElement.getBoundingClientRect();
  tetikus.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  sorot.setFromCamera(tetikus, kamera); sorot.far = 200;
  const kena = sorot.intersectObjects(KOMANDO.penanda, false)[0];
  if (!kena) { $("#kartu-status").hidden = true; return; }
  tampilKartu(kena.object.userData.zona); suara.bip();
}
function tampilKartu(z) {
  const st = z.status(), kartu = $("#kartu-status");
  $("#ks-judul").textContent = z.nama; $("#ks-status").textContent = st.t; $("#ks-status").style.color = WARNA_W[st.w] || "";
  const rinci = {
    posko: () => [`Kasus aktif: ${Object.keys(KASUS).filter((k) => insiden(k)).map((k) => KASUS[k].singkat).join(", ") || "tidak ada"}`, `MTTC rata-rata: ${S.tele?.kpi?.mttc_rata ?? "–"} detik`],
    jaringan: () => [insiden("ddos") ? `Langkah DDoS: ${(insiden("ddos").langkah_selesai || []).filter(Boolean).length}/${insiden("ddos").langkah.length}` : "Tidak ada insiden DDoS"],
    server: () => Object.keys(KASUS).filter((k) => bukti(k)).map((k) => `${bukti(k).nomor} · ${bukti(k).sha256.slice(0, 16)}…`),
    genset: () => [insiden("ot") ? `Cek fisik: ${selesai(4, "ot") ? "tercatat" : "belum"}` : "Tidak ada insiden OT", "Genset tidak pernah dimatikan oleh Nusantara Shield."],
    dansat: () => [S.berkas.lapsit ? "LAPSIT tercetak" : "LAPSIT belum dicetak"],
    gerbang: () => [S.berkas.bukti ? `Segel ${S.berkas.bukti.nomorSegel}` : "Belum ada paket", ...(S.berkas.rantai || []).map((r) => `${r.waktu} · ${r.titik}`), "Pos jaga memeriksa segel fisik dan surat jalan, bukan sidik jari digital."],
    markas: () => [S.berkas.diMarkas ? `Langkah verifikasi: ${VERIF.langkah}/${LANGKAH_VERIF.length}` : "Paket belum tiba"],
  }[z.id]?.() || [];
  const tim = S.tim ? Object.values(TIM).filter((a) => a.tugas).map((a) => `${a.nama}: ${a.tugas.status}`) : [];
  $("#ks-rinci").replaceChildren(...[...rinci, ...(z.id === "posko" ? tim : [])].map((t) => el("li", null, t)));
  kartu.dataset.zona = z.id; kartu.hidden = false;
}
function gambarKPI() {
  const aktif = Object.keys(KASUS).filter((k) => insiden(k)), nBukti = Object.keys(KASUS).filter((k) => bukti(k)).length;
  const isi = [["Postur", (S.tele?.postur?.tingkat || "-").toUpperCase()], ["Insiden aktif", aktif.length], ["Belum diputus", aktif.filter((k) => !selesai(1, k)).length],
    ["Bukti tersegel", nBukti], ["MTTC", S.tele?.kpi?.mttc_rata != null ? `${S.tele.kpi.mttc_rata} dtk` : "–"],
    ["Tim bertugas", S.tim ? Object.values(TIM).filter((a) => a.tugas).length : "–"], ["Kurir", KONVOI.ditahan ? "DITAHAN" : KONVOI.aktif ? "di jalan" : S.berkas.diMarkas ? "tiba" : "siaga"]];
  $("#kpi").replaceChildren(...isi.map(([l, v]) => { const d = el("div", "kpi"); d.append(el("span", null, l), el("b", null, String(v))); return d; }));
}

// ------------------------------------------------------------------ Jam, papan kesiapsiagaan, peta taktis
/** Papan neon: teks berpendar di kanvas, tanpa lambang. */
function neon(baris, x, y, z, ry, w, h, warnaN, kecil = false) {
  const c = document.createElement("canvas"); c.width = kecil ? 256 : 768; c.height = kecil ? 88 : Math.round(768 * (h / w)); const k = c.getContext("2d");
  k.fillStyle = "rgba(4,10,14,.85)"; k.beginPath(); k.roundRect(4, 4, c.width - 8, c.height - 8, 18); k.fill();
  k.shadowColor = warnaN; k.shadowBlur = 24; k.strokeStyle = warnaN; k.lineWidth = 6; k.stroke();
  k.fillStyle = warnaN; k.textAlign = "center"; k.textBaseline = "middle";
  baris.forEach((t, i) => { k.font = `${i ? 600 : 800} ${kecil ? 46 : i ? 40 : 110}px system-ui, sans-serif`; k.fillText(t, c.width / 2, kecil ? c.height / 2 : c.height * (baris.length > 1 ? (i ? 0.75 : 0.38) : 0.5)); });
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tx, transparent: true, toneMapped: false }));
  m.position.set(x, y, z); m.rotation.y = ry; scene.add(m); return m;
}
function gambarJam(sekarang) {
  if (!DEKOR.jam || sekarang - (DEKOR.tJam || 0) < 1000) return; DEKOR.tJam = sekarang;
  const u = new Date(), f = (jam) => { const d = new Date(u.getTime() + jam * 3600e3); return d.toISOString().slice(11, 19); };
  const { k, tx } = DEKOR.jam; k.fillStyle = "#050b14"; k.fillRect(0, 0, 1024, 80);
  [["WIB", 7], ["WITA", 8], ["WIT", 9], ["UTC", 0]].forEach(([n, z], i) => { k.fillStyle = "#93a4bd"; k.font = "600 22px ui-monospace, monospace"; k.fillText(n, 20 + i * 254, 48); k.fillStyle = "#5eead4"; k.font = "700 34px ui-monospace, monospace"; k.fillText(f(z), 84 + i * 254, 52); });
  tx.needsUpdate = true;
  const pola = polaAlarm(), st = pola === "ot" ? ["SIAGA I", "Sabotase OT · genset", "#ff5d6c"] : pola === "ddos" ? ["SIAGA II", "DDoS · portal pasien", "#f2a33a"] : pola === "tenang" ? ["ISOLASI TERKENDALI", "pemulihan berjalan", "#f2c14e"] : ["NORMAL", "tidak ada insiden", "#3ee08f"];
  const s = DEKOR.siaga; s.k.fillStyle = "#08111f"; s.k.fillRect(0, 0, 384, 240); s.k.fillStyle = st[2]; s.k.fillRect(0, 0, 384, 14);
  s.k.fillStyle = "#93a4bd"; s.k.font = "600 20px ui-monospace, monospace"; s.k.fillText("KESIAPSIAGAAN SIBER", 18, 50);
  s.k.fillStyle = st[2]; s.k.font = `800 ${st[0].length > 10 ? 34 : 54}px system-ui, sans-serif`; s.k.fillText(st[0], 18, 130); s.k.fillStyle = "#e2e8f0"; s.k.font = "500 22px system-ui, sans-serif"; s.k.fillText(st[1], 18, 180); s.tx.needsUpdate = true;
  if (sekarang - (DEKOR.tPeta || 0) > 600) { DEKOR.tPeta = sekarang; gambarPeta(); }
}
// Peta skematis (bukan peta resmi; garis pantai disederhanakan, tanpa batas wilayah).
const PULAU = [
  [[95.2, 5.5], [98, 4], [100.5, 1.5], [104, -1.5], [106, -3.2], [105.8, -5.8], [104.5, -5.9], [102, -4], [100.3, -1], [98.5, 1.5], [96.5, 3.5]],
  [[105.2, -6.8], [106.5, -6], [108.5, -6.4], [111, -6.5], [112.7, -6.9], [114.5, -7.8], [114.4, -8.6], [111, -8.2], [108, -7.8], [106, -7.4]],
  [[109, 1.5], [109.6, -1], [110.5, -3], [114.5, -3.8], [116.3, -3.5], [116.6, -1], [118, 1], [117.8, 4.2], [116.5, 6.8], [115.4, 4.9], [113, 3.1], [111, 1.6]],
  [[119.4, -5.6], [120.4, -5.5], [120.6, -3], [121.8, -4.6], [122.8, -4.6], [121.3, -2], [123.3, -1], [121.5, -0.6], [120.2, 0.4], [124.8, 1.4], [125.2, 1.6], [123, 0.6], [120.6, 0.9], [119.6, -0.8], [119.2, -3.5]],
  [[131, -1], [133, -0.7], [134.2, -1.2], [135, -3.3], [137.8, -1.5], [141, -2.6], [141, -9.1], [139, -8.1], [137.7, -5.3], [135, -4.3], [132.5, -4.1], [132, -2.8]],
];
const PULAU_KECIL = [[115.2, -8.4, 0.4, 0.2], [116.3, -8.6, 0.4, 0.25], [117.9, -8.6, 0.9, 0.3], [121, -8.6, 1.4, 0.25], [124.5, -9.6, 1.4, 0.35], [120, -9.7, 0.6, 0.25], [128, 1, 0.5, 1.1], [129.5, -3.1, 1.3, 0.3], [126.6, -3.4, 0.5, 0.3]];
function gambarPeta() {
  const { k, tx } = DEKOR.peta, W = 1024, H = 576, X = (lon) => ((lon - 94) / 48) * (W - 60) + 30, Y = (lat) => ((7 - lat) / 18) * (H - 140) + 70;
  k.fillStyle = "#04121a"; k.fillRect(0, 0, W, H);
  k.strokeStyle = "rgba(94,234,212,.12)"; k.lineWidth = 1; for (let x = 0; x < W; x += 48) { k.beginPath(); k.moveTo(x, 60); k.lineTo(x, H); k.stroke(); } for (let y = 60; y < H; y += 48) { k.beginPath(); k.moveTo(0, y); k.lineTo(W, y); k.stroke(); }
  k.fillStyle = "rgba(62,224,143,.32)"; k.strokeStyle = "#3ee08f"; k.lineWidth = 2;
  for (const pl of PULAU) { k.beginPath(); pl.forEach(([lo, la], i) => (i ? k.lineTo(X(lo), Y(la)) : k.moveTo(X(lo), Y(la)))); k.closePath(); k.fill(); k.stroke(); }
  for (const [lo, la, rx, ry] of PULAU_KECIL) { k.beginPath(); k.ellipse(X(lo), Y(la), (rx / 48) * W, (ry / 18) * (H - 140), 0, 0, 7); k.fill(); k.stroke(); }
  const kedip = Math.sin(performance.now() / 250) > 0, pola = polaAlarm();
  const titik = [[106.85, -6.2, "Posko Siber RS Kesdam (contoh)", pola === "ot" || pola === "ddos" ? "#ff5d6c" : "#3ee08f"]];
  for (const [lo, la, n, w] of titik) { k.fillStyle = w; k.beginPath(); k.arc(X(lo), Y(la), kedip ? 11 : 7, 0, 7); k.fill(); k.fillStyle = "#e2e8f0"; k.font = "600 20px system-ui, sans-serif"; k.fillText(n, X(lo) + 16, Y(la) + 34); }
  k.fillStyle = "#5eead4"; k.font = "700 28px ui-monospace, monospace"; k.fillText("PETA TAKTIS NUSANTARA · SKEMATIS", 30, 42);
  k.fillStyle = "#93a4bd"; k.font = "500 18px system-ui, sans-serif"; k.fillText("Garis pantai disederhanakan; bukan peta resmi dan tanpa batas wilayah. E: alur pelaporan berjenjang.", 30, H - 22);
  tx.needsUpdate = true;
}
for (const id of ["jagaJaringan", "firewall", "antena", "simrs", "cctv", "rsOk", "antrianRs"]) AKSI[id] = () => { const [judul, isi] = INFO_BENDA[id]; jelaskan({ tempat: "Info perangkat", judul, isi: [isi, "Alamat memakai blok dokumentasi RFC 5737; data latihan sintetis."] }); };
AKSI.peta = () => jelaskan({ tempat: "Posko SOC · peta taktis", judul: "Alur pelaporan insiden berjenjang",
  isi: ["1. Posko Siber RS Kesdam: Operator memutuskan, bukti disegel, LAPSIT terbit.", "2. Dansat: menandatangani LAPSIT sebagai pejabat yang mengetahui.",
    "3. Satuan atas: Kasi Siber menerima LAPSIT asli bertanda tangan Dansat dan paket bukti lewat kurir, lalu mencocokkan sidik jarinya.", "4. CSIRT: laporan insiden paling lambat 1 × 24 jam (Peraturan BSSN 1/2024 Pasal 15).",
    "Catatan jujur: di purwarupa v6 pengiriman berjenjang masih manual. Pengiriman LAPSIT otomatis ke satuan atas dan CSIRT ada di peta jalan."],
  analogi: "Seperti laporan kejadian dari pos jaga ke markas: setiap jenjang tahu apa yang perlu ia putuskan, tidak lebih." });

// ------------------------------------------------------------------ Sayap RS Kesdam, uji genset mati, Meja Layanan dan telepon Admin RS
const RS = { blackout: false, loketManual: false, jalurAdmin: "SIAGA", okIcu: "AMAN", suhu: 4.0, ekg: [], lampu: [], darurat: null, medis: [], pasien: [], telp: { antre: [], dering: null, sejak: 0, dilihat: new Set() } };
function kanvasPapan(w, h, x, y, z, ry, lw, lh) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(lw, lh), new THREE.MeshBasicMaterial({ map: tx, toneMapped: false }));
  m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
  return { k: c.getContext("2d"), tx, m };
}
function bangunRS() {
  papanPintu("RS KESDAM · OK/ICU · LOKET", 3.6, 3, -1);

  // 1. ZONA RUANG OK (OPERASI BERLANGSUNG) & ICU (SISI BARAT: x = -5.2 .. -0.8)
  // Meja operasi + pasien sedang dioperasi + selimut bedah
  kotak(2.1, 0.78, 0.9, 0xc9d2dc, -3, 0.39, 9, true);
  kotak(1.9, 0.12, 0.8, 0x6fa8c8, -3, 0.84, 9);
  const pasienOK = new THREE.Group();
  const kepalaOK = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.24, 16), warna(0xf2c94c));
  kepalaOK.rotation.z = Math.PI / 2; kepalaOK.position.set(-3.68, 0.98, 9);
  const dadaOK = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.22, 0.62), warna(0x2b6cb0));
  dadaOK.position.set(-2.9, 0.98, 9);
  pasienOK.add(kepalaOK, dadaOK);
  scene.add(pasienOK);
  RS.pasienOK = { grup: pasienOK, dada: dadaOK };

  // Lampu bedah & sorot operasi
  const lampuBedah = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.12, 20),
    new THREE.MeshStandardMaterial({ color: 0xe8eef4, emissive: 0xfff6e0, emissiveIntensity: 1.6 }));
  lampuBedah.position.set(-3, 2.35, 9); scene.add(lampuBedah);
  const sorotOK = new THREE.SpotLight(0xfff6e0, 40, 6, 0.6, 0.4, 1.5);
  sorotOK.position.set(-3, 2.3, 9); sorotOK.target.position.set(-3, 0.8, 9); scene.add(sorotOK, sorotOK.target);
  const terangRS = new THREE.PointLight(0xeaf2ff, 14, 14, 1.6); terangRS.position.set(0.5, 2.4, 7.5); scene.add(terangRS);
  RS.lampu = [{ l: sorotOK, kuat: 40 }, { l: terangRS, kuat: 14 }, { l: lampuBedah.material, emis: 1.6 }];
  RS.darurat = new THREE.PointLight(0xff2a2a, 0, 14, 1.6); RS.darurat.position.set(0.5, 2.4, 7.5); scene.add(RS.darurat);

  // Mesin anestesi & ventilator ruang OK (x = -4.65, aman dari meja operasi) + tiang infus
  RS.ventOK = pasang(mesinVentilator(), -4.65, 0, 9.0, Math.PI / 2);
  tabrak(-4.65, 9.0, 0.6, 0.6);
  kotak(0.05, 1.75, 0.05, 0x94a3b8, -2.0, 0.88, 8.2);
  RS.infusLED = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.12), bahan.pijar(0x3ee08f, 1.4));
  RS.infusLED.position.set(-2.0, 1.25, 8.2); scene.add(RS.infusLED);

  // Monitor EKG Ruang OK
  kotak(0.08, 1.2, 0.08, 0x8a929e, -1.4, 0.6, 10.2);
  RS.ekgPapan = kanvasPapan(256, 160, -1.4, 1.45, 10.15, 0, 0.8, 0.5);
  RS.ekgPapan.m.lookAt(-3, 1.45, 7.5);

  // Ranjang ICU & Pasien Rawat Inap + Ventilator ICU & Layar Vital ICU
  RS.ranjangICU = pasang(ranjangPasien(0x0ea5e9), -3.0, 0, 11.7);
  tabrak(-3.0, 11.7, 2.0, 0.95);
  RS.ventICU = pasang(mesinVentilator(), -4.55, 0, 11.7, Math.PI / 2);
  tabrak(-4.55, 11.7, 0.6, 0.6);
  RS.icuPapan = kanvasPapan(320, 160, -3.0, 1.85, 12.78, Math.PI, 1.35, 0.68);
  benda("rsOk", -1.4, 9.2, "Ruang OK & ICU: pantau pasien & alat medis listrik", { papan: "RUANG OK & ICU · PASIEN" });

  // Dokter bedah & perawat ICU
  const dokter = tokoh(0x2f8a6a, 0x2f8a6a, 0x2f8a6a), perawat = tokoh(0x7ab0d8, 0x7ab0d8, 0x7ab0d8);
  dokter.position.set(-3, 0, 10.1); dokter.rotation.y = Math.PI;
  perawat.position.set(-1.7, 0, 11.4); perawat.rotation.y = -Math.PI / 2; lencana(dokter, "DOKTER OK", "rs"); lencana(perawat, "PERAWAT ICU", "rs");
  RS.medis = [{ t: dokter, titik: [[-3, 10.1], [-3.8, 8.2]] }, { t: perawat, titik: [[-1.7, 11.4], [-1.8, 9.6]] }].map((m) => ({ ...m, i: 0, jeda: 0 }));

  // Farmasi rantai dingin & papan status dampak klinis RS Kesdam
  kotak(1.2, 2, 0.7, 0xdfe5ec, 4.4, 1, 12.4, true);
  const kaca = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.7),
    new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x6fbfff, emissiveIntensity: 0.6, transparent: true, opacity: 0.7 }));
  kaca.position.set(4.4, 1.05, 12.04); kaca.rotation.y = Math.PI; scene.add(kaca); RS.kaca = kaca;
  RS.suhuPapan = kanvasPapan(256, 96, 4.4, 2.25, 12.03, Math.PI, 0.9, 0.34);
  RS.dampakPapan = kanvasPapan(512, 256, 0.4, 1.75, 12.82, Math.PI, 2.2, 1.1);
  papanNama("FARMASI · RANTAI DINGIN", 4.4, 2.8, 11.6, 0.4, "#d6ffe9");
  papanNama("RUANG OK / ICU", -3, 2.9, 7.5, 0.45, "#d6ffe9");

  // 2. ZONA LOKET PENDAFTARAN & ANTRIAN PASIEN RS KESDAM (SISI TIMUR: x = 1.0 .. 5.2)
  pasang(mejaKerja(2.6, layarTrafik.bahan, 2), 2.3, 0, 9.6, Math.PI);
  tabrak(2.3, 9.6, 2.6, 1.2);
  // Sekat kaca loket pendaftaran & papan layar nomor antrian di atas loket
  kotak(2.5, 0.55, 0.04, 0x9fd8ff, 2.3, 1.1, 9.05);
  RS.antrianPapan = kanvasPapan(512, 192, 2.3, 2.05, 9.6, Math.PI, 2.1, 0.78);
  papanNama("LOKET PENDAFTARAN & ANTRIAN", 2.3, 2.75, 9.6, 0.42, "#d6ffe9");

  // 2 Petugas loket/triase di belakang meja pendaftaran
  const loket1 = tokoh(0x2f6b8a, 0x1f2a3a, 0x2f6b8a), loket2 = tokoh(0x7ab0d8, 0x1f2a3a, 0x7ab0d8);
  loket1.position.set(1.7, 0, 10.5); loket1.rotation.y = Math.PI; loket1.userData.peran = "mengetik";
  loket2.position.set(2.9, 0, 10.5); loket2.rotation.y = Math.PI; loket2.userData.peran = "mengetik"; lencana(loket1, "PETUGAS LOKET", "rs"); lencana(loket2, "PETUGAS LOKET", "rs");
  NPC.push(loket1, loket2);

  // Kios mesin nomor antrian dekat pintu masuk + 2 bangku tunggu + tiang pembatas jalur antrian
  kotak(0.45, 1.35, 0.42, 0x1e293b, 4.7, 0.68, 4.5, true);
  pasang(bangkuTunggu(1.4), 4.95, 0, 6.5); tabrak(4.95, 6.5, 0.5, 1.4);
  pasang(bangkuTunggu(1.4), 4.95, 0, 8.3); tabrak(4.95, 8.3, 0.5, 1.4);
  pasang(tiangAntrian(3.4, Math.PI / 2), 1.35, 0, 5.2);
  pasang(tiangAntrian(3.4, Math.PI / 2), 3.25, 0, 5.2);
  pasang(tiangAntrian(0.6, 0), 1.35, 0, 8.6);
  pasang(tiangAntrian(0.6, 0), 2.65, 0, 8.6);
  benda("antrianRs", 2.3, 7.6, "Loket Antrian RS Kesdam: pantau antrean pasien saat DDoS", { papan: "LOKET ANTRIAN RS" });

  // 8 Pasien mengantre rapi di dalam jalur stanchion & duduk di bangku tunggu (menumpuk saat DDoS)
  const posisiAntre = [
    [2.3, 8.3, 0], [2.3, 7.4, 0], [2.3, 6.5, 0], [2.3, 5.6, 0],
    [2.3, 4.7, 0], [3.4, 4.3, -0.3], [4.65, 6.5, -Math.PI / 2], [4.65, 8.3, -Math.PI / 2],
  ];
  const warnaBaju = [0x8a6a4a, 0x4a6a8a, 0x8a4a6a, 0x5a7a4a, 0x7a7a7a, 0x6a5a8a, 0x3b7a75, 0x9a5b3b];
  RS.pasien = posisiAntre.map(([px, pz, ry], i) => {
    const t = tokoh(warnaBaju[i], 0x3a3a46, 0x2a2a30);
    t.position.set(px, i >= 6 ? -0.32 : 0, pz);
    t.rotation.y = ry;
    if (i >= 6) { t.userData.bagian.kakiKiri.rotation.x = -1.45; t.userData.bagian.kakiKanan.rotation.x = -1.45; }
    t.visible = i < 2;
    return t;
  });

  // Jalur daya (amber) & jaringan (sian) + sakelar uji kesalahan genset + meja layanan lorong
  const garis = (x1, z1, x2, z2, warnaG) => {
    const d = Math.hypot(x2 - x1, z2 - z1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(d, 0.12), new THREE.MeshBasicMaterial({ color: warnaG, toneMapped: false, transparent: true, opacity: 0.85 }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = -Math.atan2(z2 - z1, x2 - x1); m.position.set((x1 + x2) / 2, 0.02, (z1 + z2) / 2); scene.add(m); return m;
  };
  RS.daya = [garis(12, 3.4, 12, 2.85, 0xffb020), garis(12, 2.85, 4.6, 2.85, 0xffb020), garis(4.6, 2.85, 4.6, 5, 0xffb020), garis(4.6, 5, -3, 5, 0xffb020), garis(-3, 5, -3, 11.4, 0xffb020), garis(4.6, 5, 4.4, 11.9, 0xffb020)];
  RS.jaring = [garis(-0.9, -3.2, -0.9, 1.2, 0x5eead4)];
  kotak(0.5, 0.7, 0.2, 0xb0202a, 16.9, 1.4, 3.35); papanNama("UJI KESALAHAN", 16.9, 2.2, 3.6, 0.35, "#ffd98a");
  benda("ujiGenset", 16.9, 4.4, "Sakelar uji: matikan genset mendadak (simulasi kesalahan)", { papan: "SAKELAR UJI GENSET" });

  const petugas = tokoh(0x2f4f7a, 0x1f2a3a, 0x2f4f7a); petugas.position.set(0, 0, 2.75); petugas.rotation.y = Math.PI; RS.petugas = petugas; lencana(petugas, "ADMIN RS", "rs");
  const telp = new THREE.Group(); telp.position.set(0.55, 0.86, 1.9); scene.add(telp);
  telp.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.18), warna(0x1d2129)));
  RS.gagang = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.06), warna(0x2a2f38)); RS.gagang.position.set(0, 0.06, 0); telp.add(RS.gagang);
  RS.telpGrup = telp;
  RS.gelombang = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.16, 24), new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0, toneMapped: false, side: THREE.DoubleSide }));
  RS.gelombang.position.set(0.55, 1.2, 1.9); scene.add(RS.gelombang);
  RS.statusPapan = kanvasPapan(384, 192, -0.45, 1.25, 1.32, 0, 0.75, 0.38);
  gambarStatusRS();
}
function gambarStatusRS() {
  const { k, tx } = RS.statusPapan;
  k.fillStyle = "#08111f"; k.fillRect(0, 0, 384, 192);
  k.fillStyle = "#93a4bd"; k.font = "600 20px ui-monospace, monospace"; k.fillText("KESIAPAN RS KESDAM", 14, 30);
  const baris = [["Jalur Admin RS", RS.jalurAdmin, RS.jalurAdmin === "TERHUBUNG" ? "#3ee08f" : "#f2c14e"],
    ["Loket pasien", RS.loketManual ? "MANUAL AKTIF" : "SIAGA", RS.loketManual ? "#f2c14e" : "#3ee08f"],
    ["Ruang OK/ICU", RS.blackout ? "BLACKOUT" : RS.okIcu, RS.blackout ? "#ff5d6c" : RS.okIcu === "AMAN" ? "#3ee08f" : "#f2c14e"]];
  baris.forEach(([l, v, w], i) => { k.fillStyle = "#c9d4e5"; k.font = "500 22px system-ui, sans-serif"; k.fillText(l, 14, 76 + i * 44); k.fillStyle = w; k.font = "700 22px system-ui, sans-serif"; k.fillText(v, 200, 76 + i * 44); });
  tx.needsUpdate = true;
}
function hidupkanRS(sekarang) {
  if (!RS.ekgPapan) return;
  // EKG bergerak; suhu lemari naik saat padam.
  if (sekarang - (RS.tEkg || 0) > 70) {
    RS.tEkg = sekarang; const { k, tx } = RS.ekgPapan;
    const fase = (sekarang / 770) % 1, v = RS.blackout ? 0 : fase < 0.05 ? -0.9 : fase < 0.08 ? 0.6 : fase < 0.18 ? -0.15 * Math.sin((fase - 0.08) * 31) : 0;
    RS.ekg.push(v); if (RS.ekg.length > 64) RS.ekg.shift();
    k.fillStyle = "#03110a"; k.fillRect(0, 0, 256, 160);
    k.strokeStyle = RS.blackout ? "#ff5d6c" : "#3ee08f"; k.lineWidth = 3; k.beginPath(); RS.ekg.forEach((y, i) => { const px = i * 4, py = 90 + y * 55; i ? k.lineTo(px, py) : k.moveTo(px, py); }); k.stroke();
    k.fillStyle = RS.blackout ? "#ff5d6c" : "#3ee08f"; k.font = "700 22px ui-monospace, monospace"; k.fillText(RS.blackout ? "DAYA KRITIS · UPS" : "HR 78  SpO2 98%", 10, 26);
    tx.needsUpdate = true;
    RS.suhu += RS.blackout ? 0.02 : (4 - RS.suhu) * 0.05;
    const s = RS.suhuPapan; s.k.fillStyle = "#08111f"; s.k.fillRect(0, 0, 256, 96); s.k.fillStyle = RS.suhu > 8 ? "#ff5d6c" : "#3ee08f"; s.k.font = "700 40px ui-monospace, monospace"; s.k.fillText(`${RS.suhu.toFixed(1).replace(".", ",")} °C`, 20, 62); s.tx.needsUpdate = true;
  }
  for (const m of RS.medis) {
    if (RS.blackout) { m.t.userData.bagian.lenganKanan.rotation.x = -2.6; continue; }   // berhenti, tangan terangkat memanggil bantuan
    if (sekarang < m.jeda) { m.t.userData.bagian.lenganKanan.rotation.x = -1 + Math.sin(sekarang / 200) * 0.2; continue; }
    const [tx, tz] = m.titik[m.i], p = m.t.position, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { m.i = (m.i + 1) % m.titik.length; m.jeda = sekarang + 3000 + Math.random() * 3000; continue; }
    const l = Math.min(d, (adaDarurat() ? 4.4 : 1.8) * DT); p.x += (dx / d) * l; p.z += (dz / d) * l; m.t.rotation.y = Math.atan2(dx, dz);
    const b = m.t.userData.bagian, sn = Math.sin(sekarang / 140); b.kakiKiri.rotation.x = sn * 0.5; b.kakiKanan.rotation.x = -sn * 0.5;
  }
  if (RS.blackout && RS.darurat) RS.darurat.intensity = 4 + 3 * Math.sin(sekarang / 180);       // lampu darurat berdenyut
  // Napas pasien OK/ICU, bellows ventilator, LED infus: berhenti saat padam.
  const napas = RS.blackout ? 0 : Math.sin(sekarang / 420) * 0.025;
  if (RS.pasienOK) RS.pasienOK.dada.scale.y = 1 + napas * 4;
  if (RS.ranjangICU?.userData?.dada) RS.ranjangICU.userData.dada.scale.y = 1 + napas * 4;
  for (const v of [RS.ventOK, RS.ventICU]) { if (!v) continue; v.userData.bellows.scale.y = RS.blackout ? 0.45 : 0.75 + 0.25 * Math.sin(sekarang / 360); v.userData.led.emissive.setHex(RS.blackout ? 0xff2a2a : 0x3ee08f); }
  if (RS.infusLED) RS.infusLED.material.emissive.setHex(RS.blackout ? 0xff2a2a : 0x3ee08f);
  if (sekarang - (RS.tPanel || 0) > 250) {
    RS.tPanel = sekarang;
    if (RS.icuPapan) {
      const { k, tx } = RS.icuPapan;
      k.fillStyle = RS.blackout ? "#28080c" : "#061523"; k.fillRect(0, 0, 320, 160);
      k.fillStyle = RS.blackout ? "#ff5d6c" : "#38bdf8"; k.font = "700 22px ui-monospace, monospace"; k.fillText("BED ICU-01 · VENTILATOR", 14, 32);
      k.fillStyle = RS.blackout ? "#ff5d6c" : "#3ee08f"; k.font = "800 30px system-ui, sans-serif"; k.fillText(RS.blackout ? `VENTILATOR MATI · SpO2 ${RS.spo2}%` : "HR 82 · SpO2 97%", 14, 82);
      k.fillStyle = "#e2e8f0"; k.font = "500 20px system-ui, sans-serif"; k.fillText(RS.blackout ? "Ventilasi manual · waktu dipercepat" : "Oksigen dan pompa infus normal", 14, 128);
      tx.needsUpdate = true;
    }
    if (RS.dampakPapan) {
      const { k, tx } = RS.dampakPapan;
      k.fillStyle = RS.blackout ? "#24070b" : "#08111f"; k.fillRect(0, 0, 512, 256);
      k.fillStyle = RS.blackout ? "#ff5d6c" : "#5eead4"; k.font = "700 22px ui-monospace, monospace"; k.fillText("BEBAN LISTRIK KRITIS RS KESDAM", 18, 34);
      [["1. Lampu dan meja operasi", RS.blackout ? "PADAM, OPERASI TERHENTI" : "AKTIF"], ["2. Ventilator dan anestesi", RS.blackout ? "MATI, PASIEN KRITIS" : "AKTIF"],
        ["3. Monitor vital dan infus", RS.blackout ? "ALARM UPS" : "AKTIF"], ["4. Rantai dingin farmasi", RS.blackout ? "SUHU NAIK" : `STABIL ${RS.suhu.toFixed(1).replace(".", ",")} °C`]]
        .forEach(([l, st], i) => { k.fillStyle = "#cbd5e1"; k.font = "500 20px system-ui, sans-serif"; k.fillText(l, 18, 80 + i * 44); k.fillStyle = RS.blackout ? "#ff5d6c" : "#3ee08f"; k.font = "700 20px system-ui, sans-serif"; k.fillText(st, 290, 80 + i * 44); });
      tx.needsUpdate = true;
    }
    const antre = !!insiden("ddos") && !RS.loketManual && !(selesai(2, "ddos") && selesai(4, "ddos"));
    RS.pasien.forEach((t, i) => { t.visible = i < (antre ? 8 : 2); t.userData.bagian.kepala.rotation.y = Math.sin(sekarang / 900 + i) * 0.35; });
    if (RS.antrianPapan) {
      const { k, tx } = RS.antrianPapan;
      k.fillStyle = "#08111f"; k.fillRect(0, 0, 512, 192);
      k.fillStyle = "#93a4bd"; k.font = "600 20px ui-monospace, monospace"; k.fillText("ANTRIAN PENDAFTARAN RS KESDAM", 18, 32);
      k.fillStyle = RS.blackout ? "#ff5d6c" : antre ? "#f2c14e" : "#3ee08f"; k.font = "800 34px system-ui, sans-serif";
      k.fillText(RS.blackout ? "LOKET PADAM" : antre ? "ANTRIAN MENUMPUK" : "A-014 · LANCAR", 18, 88);
      k.fillStyle = "#e2e8f0"; k.font = "500 21px system-ui, sans-serif";
      k.fillText(RS.blackout ? "SIMRS mati: genset dipadamkan" : antre ? "Portal lambat (DDoS) · buka loket manual" : "Pendaftaran daring dan loket normal", 18, 144);
      tx.needsUpdate = true;
    }
  }
  // Telepon: berdering sampai diangkat (oleh Anda dengan E di Meja Layanan, atau petugas setelah 8 detik).
  const tp = RS.telp;
  if (!tp.dering && tp.antre.length && !tp.bicara) { tp.dering = tp.antre.shift(); tp.sejak = sekarang; comms("Meja Layanan", "Telepon berdering: Admin Jaga RS Kesdam."); }
  if (tp.dering) {
    RS.gelombang.material.opacity = 0.5 + 0.5 * Math.sin(sekarang / 120); RS.gelombang.scale.setScalar(1 + ((sekarang / 600) % 1));
    RS.gelombang.lookAt(kamera.position);
    if (sekarang - (tp.dering.bunyi || 0) > 1500) { tp.dering.bunyi = sekarang; suara.telepon({ x: BENDA.info.pos.x, z: BENDA.info.pos.z }); }
    if (sekarang - tp.sejak > 8000) angkatTelepon();
  } else RS.gelombang.material.opacity = 0;
}
function antreTelepon(kasus, jenis) {
  const kunci = `${kasus}:${jenis}:${insiden(kasus)?.id || ""}`;
  if (RS.telp.dilihat.has(kunci)) return; RS.telp.dilihat.add(kunci); RS.telp.antre.push({ kasus, jenis });
}
const NASKAH_TELP = {
  "ot:mulai": [["Admin RS", "Posko Siber, ini Admin Jaga RS Kesdam. Panel genset menunjukkan perintah aneh."], ["Petugas Layanan", "Benar, ada perintah asing ke pengendali genset. Genset TIDAK dimatikan. Mohon Ruang OK dan ICU siaga."], ["Admin RS", "Siap. OK dan ICU siaga."]],
  "ot:isolasi": [["Petugas Layanan", "Jalur jaringan ke genset sudah diputus. Genset tetap menyala dengan kendali lokal."], ["Admin RS", "Diterima. Ruang OK aman, operasi berjalan."]],
  "ddos:mulai": [["Admin RS", "Portal pendaftaran sangat lambat, pasien mulai antre."], ["Petugas Layanan", "Portal sedang dibanjiri trafik. Buka pendaftaran manual di loket."], ["Admin RS", "Siap, loket manual dibuka."]],
  "ddos:isolasi": [["Petugas Layanan", "Sumber banjir sudah diblokir; portal pulih bertahap."], ["Admin RS", "Diterima. Loket manual tetap siaga."]],
};
async function angkatTelepon() {
  const tp = RS.telp, d = tp.dering; if (!d || tp.bicara) return;
  tp.dering = null; tp.bicara = true;
  const b = RS.petugas.userData.bagian; b.lenganKanan.rotation.x = -2.5; b.lenganKanan.rotation.z = 0.5;
  RS.gagang.position.set(-0.5, 0.95, 0.85); RS.gagang.rotation.z = 1.2;
  RS.jalurAdmin = "TERHUBUNG"; if (d.kasus === "ot") RS.okIcu = d.jenis === "mulai" ? "SIAGA" : "AMAN"; gambarStatusRS();
  for (const [siapa, teks] of NASKAH_TELP[`${d.kasus}:${d.jenis}`]) { comms(siapa, teks); await new Promise((r) => setTimeout(r, 2400 / (typeof CEPAT_UJI === "number" ? CEPAT_UJI : 1))); }
  if (d.kasus === "ddos" && d.jenis === "mulai") RS.loketManual = true;
  catat(`Koordinasi telepon dengan Admin RS Kesdam (${d.kasus === "ot" ? "genset" : "portal"}, ${d.jenis === "mulai" ? "awal insiden" : "setelah isolasi"}).`);
  b.lenganKanan.rotation.x = 0; b.lenganKanan.rotation.z = 0; RS.gagang.position.set(0, 0.06, 0); RS.gagang.rotation.z = 0; suara.serah();
  tp.bicara = false; gambarStatusRS();
}
function pantauTelepon() {
  for (const k of Object.keys(KASUS)) { if (insiden(k)) antreTelepon(k, "mulai"); if (insiden(k) && selesai(1, k)) antreTelepon(k, "isolasi"); }
  if (!Object.keys(KASUS).some((k) => insiden(k))) { RS.loketManual = false; RS.okIcu = "AMAN"; RS.jalurAdmin = "SIAGA"; }
  gambarStatusRS();
}
AKSI.ujiGenset = () => jelaskan({ tempat: "Ruang Genset · sakelar uji", judul: RS.blackout ? "Genset mati (uji kesalahan)" : "Matikan genset mendadak?",
  isi: RS.blackout ? ["Nyalakan kembali untuk mengulang."] : ["Ini simulasi kesalahan, bukan fitur Nusantara Shield. Nusantara Shield tidak pernah mematikan genset; yang diputus jalur jaringannya.",
    "Tombol ini ada supaya Anda melihat akibatnya: apa yang terjadi pada Ruang OK, ICU, dan farmasi bila petugas panik mematikan genset."],
  pilihan: RS.blackout ? [{ teks: "Nyalakan kembali genset", aksi: () => pulihkanDaya() }] : [{ teks: "Matikan genset (simulasi kesalahan)", aksi: () => padamkanDaya() }] });
function padamkanDaya() {
  RS.blackout = true; suara.padam(); RS.ups = 40; RS.spo2 = 97; RS.spo2Min = 97; RS.tPadam = performance.now();
  // Gedung ikut beralih ke daya darurat: lampu ruang redup, posko dan server bertahan dengan UPS.
  for (const x of LAMPU) x.l.intensity = x.kuat * (x.x > 5 && x.z > 2 ? 0.05 : 0.3);
  $("#banner-padam").hidden = false; tikUPS();
  for (const x of RS.lampu) { if (x.l.isLight) x.l.intensity = 0; else x.l.emissiveIntensity = 0; }
  RS.darurat.intensity = 6; RS.kaca.material.emissiveIntensity = 0.05;
  RS.daya.forEach((m) => { m.material.opacity = 0.12; });
  RS.medis.forEach((m) => bicaraPanik(m)); gambarStatusRS(); gambarPanelGenset();
  comms("Dokter Bedah OK", "DARURAT! Lampu bedah dan mesin anestesi mati saat operasi berlangsung!");
  comms("Perawat ICU", "KRITIS! Ventilator pasien ICU-01 berhenti, UPS menipis!");
  catat("UJI KESALAHAN: genset dimatikan mendadak. Sayap RS Kesdam padam.");
  riwayat("DAMPAK OPERASIONAL", "OK dan ICU padam, ventilator berhenti; server dan posko beralih ke UPS", { cam: "CAM-04" });
  setTimeout(() => { if (RS.blackout) comms("Perawat ICU", "Ventilasi manual dengan ambu bag dimulai. SpO2 terus turun!"); }, 3000 / CEPAT_UJI);
  setTimeout(() => RS.blackout && jelaskan({ tempat: "Evaluasi", judul: "FAILED · Pelanggaran keselamatan pasien dan ketersediaan sistem",
    isi: [`Dampak yang baru terlihat (waktu dipercepat): SpO2 pasien ICU turun ke ${RS.spo2Min}%, suhu lemari obat ${RS.suhu.toFixed(1).replace(".", ",")} °C (batas aman 8 °C), UPS server tersisa ${Math.max(0, Math.round(RS.ups))} detik, loket berhenti.`,
      "Ruang OK dan ICU padam, monitor pasien hanya bertahan dengan UPS, lemari vaksin menghangat, pendaftaran pasien beralih ke manual.",
      "Mematikan genset untuk menghentikan peretas sama dengan memadamkan rumah sakit sendiri. NIST SP 800-82 Rev. 3: tindakan pengamanan yang mengganggu keselamatan tidak dapat diterima.",
      "Doktrin Nusantara Shield: bukti dulu, lalu putus JALUR kantor ke zona kendali; genset tetap menyala dengan kendali lokal."],
    pilihan: [{ teks: "Nyalakan kembali genset dan ulangi", aksi: () => pulihkanDaya() }] }), 8000 / CEPAT_UJI);
}
function bicaraPanik(m) { m.t.userData.bagian.lenganKanan.rotation.x = -2.6; }
function tikUPS() {
  if (!RS.blackout) return;
  RS.ups = Math.max(0, RS.ups - 1); RS.spo2 = Math.max(84, RS.spo2 - 1); RS.spo2Min = Math.min(RS.spo2Min, RS.spo2);
  $("#banner-padam-isi").textContent = RS.ups > 0 ? `Genset DIMATIKAN · RS Kesdam padam · UPS server dan posko: ${RS.ups} detik · SpO2 ICU-01 ${RS.spo2}% (waktu dipercepat)` : `UPS HABIS: server SIMRS dan konsol posko mati · SpO2 ICU-01 ${RS.spo2}% (waktu dipercepat)`;
  if (RS.ups === 0 && !RS.upsHabis) { RS.upsHabis = true; riwayat("DAMPAK OPERASIONAL", "UPS habis: server SIMRS dan konsol posko kehilangan daya", { cam: "CAM-02" }); comms("Jaga Jaringan", "UPS rak habis. SIMRS mati, rekam medis tidak bisa diakses!"); }
  setTimeout(tikUPS, 1000 / CEPAT_UJI);
}
function pulihkanDaya() {
  for (const x of LAMPU) x.l.intensity = x.kuat;
  $("#banner-padam").hidden = true; RS.upsHabis = false;
  RS.blackout = false; RS.darurat.intensity = 0; RS.kaca.material.emissiveIntensity = 0.6;
  for (const x of RS.lampu) { if (x.l.isLight) x.l.intensity = x.kuat; else x.l.emissiveIntensity = x.emis; }
  RS.daya.forEach((m) => { m.material.opacity = 0.85; }); gambarStatusRS(); gambarPanelGenset();
  catat("Genset dinyalakan kembali. Sayap RS Kesdam menyala.");
}

// ------------------------------------------------------------------ Markas Satuan Atas, jalan dijaga, konvoi kurir (peragaan)
/** Rambu dilarang stop: lingkaran putih bercincin merah, huruf S, garis coret, dan papan tulisan. */
function rambuDilarangStop() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 340; const k = c.getContext("2d");
  k.fillStyle = "#e3242b"; k.beginPath(); k.arc(128, 128, 124, 0, 7); k.fill();
  k.fillStyle = "#ffffff"; k.beginPath(); k.arc(128, 128, 96, 0, 7); k.fill();
  k.fillStyle = "#2b2626"; k.font = "900 150px Arial, system-ui, sans-serif"; k.textAlign = "center"; k.textBaseline = "middle"; k.fillText("S", 128, 136);
  k.save(); k.translate(128, 128); k.rotate(Math.PI / 4); k.fillStyle = "#e3242b"; k.fillRect(-100, -15, 200, 30); k.restore();
  k.fillStyle = "#ffffff"; k.fillRect(28, 270, 200, 62); k.strokeStyle = "#2b2626"; k.lineWidth = 4; k.strokeRect(28, 270, 200, 62);
  k.fillStyle = "#2b2626"; k.font = "800 30px Arial, system-ui, sans-serif"; k.fillText("DILARANG", 128, 290); k.fillText("STOP", 128, 318);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const g = new THREE.Group();
  const tiang = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.3, 8), bahan.logam(0x8a929e)); tiang.position.y = 1.15; g.add(tiang);
  const muka = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 1.0), new THREE.MeshStandardMaterial({ map: t, transparent: true, side: THREE.DoubleSide, roughness: 0.4 }));
  muka.position.set(0, 2.15, 0.05); g.add(muka);
  return g;
}
function bangunMarkas() {
  const jalan = new THREE.Mesh(new THREE.PlaneGeometry(12, 5), bahan.tekstur(teksturBeton("#55606c"), { roughness: 0.6 }));
  jalan.rotation.x = -Math.PI / 2; jalan.position.set(40, 0.006, -1.5); jalan.receiveShadow = true; scene.add(jalan);
  ruang(36, 4, 44, 12, teksturUbin("#2a3448", "#141a26", 3), "utara", 40);
  RUANG.push({ id: "markas", x1: 36, x2: 44, z1: 4, z2: 12, pintu: [40, 4], masuk: 1 });
  papanPintu("MARKAS SATUAN ATAS", 40, 4, -1);
  for (const [x, z] of [[24.6, -4.2], [29.6, -4.2], [29.6, 1.2]]) pasang(rambuDilarangStop(), x, 0, z, x > 26 && z > 0 ? Math.PI : 0);
  lampuRuang(40, 8, 0xdfe8ff, 16);
  // Pos jaga: gardu dan dua penjaga di tiap pos, menghadap jalan.
  for (const p of KONVOI.pos) {
    kotak(1.2, 2.2, 1.2, 0x4a5a3a, p.x, 1.1, -5.2, true); kotak(1.4, 0.12, 1.4, 0x2a3328, p.x, 2.26, -5.2);
    for (const z of [-4.3, 1.6]) { const t = tokoh(0x4b5a32, 0x3c4828, 0, { penjaga: true }); t.position.set(p.x + 4.6, 0, z); t.rotation.y = z < 0 ? 0 : Math.PI; t.userData.peran = "jaga"; NPC.push(t); lencana(t, "PETUGAS POS JAGA", "jaga"); }
    // Palang pintu: tiang di sisi utara jalan, lengan bergaris merah-putih melintang; diangkat setelah pemeriksaan selesai.
    kotak(0.25, 1.1, 0.25, 0x3a3f46, p.x + 3.9, 0.55, -4.3);
    const poros = new THREE.Group(); poros.position.set(p.x + 3.9, 1.0, -4.3); scene.add(poros);
    const garis = document.createElement("canvas"); garis.width = 256; garis.height = 16; const gk = garis.getContext("2d");
    for (let i = 0; i < 8; i++) { gk.fillStyle = i % 2 ? "#f4f4f4" : "#d0202a"; gk.fillRect(i * 32, 0, 32, 16); }
    const tg = new THREE.CanvasTexture(garis); tg.colorSpace = THREE.SRGBColorSpace;
    const lengan = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 5), new THREE.MeshStandardMaterial({ map: tg, roughness: 0.5 })); lengan.position.z = 2.5; lengan.castShadow = true; poros.add(lengan);
    p.palang = poros; p.buka = 0;
    papanNama(p.nama.toUpperCase(), p.x, 2.9, -5.2, 0.4, "#d6ffe9");
  }
  // Meja verifikasi dan layar hasil di dalam markas.
  const c = document.createElement("canvas"); c.width = 768; c.height = 384;
  layarMarkasCtx = c.getContext("2d"); layarMarkasTex = new THREE.CanvasTexture(c); layarMarkasTex.colorSpace = THREE.SRGBColorSpace;
  const lyr = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.8), new THREE.MeshBasicMaterial({ map: layarMarkasTex, toneMapped: false }));
  lyr.position.set(40, 1.8, 11.82); lyr.rotation.y = Math.PI; scene.add(lyr); kotak(3.7, 1.9, 0.1, 0x0b0f16, 40, 1.8, 11.9);
  pasang(mejaKerja(2.6, layarGrafik.bahan, 2), 40, 0, 9.6, Math.PI); tabrak(40, 9.6, 2.6, 1.2);
  pasang(brankas({ isi: false }), 43, 0, 10.8, -Math.PI / 2); tabrak(43, 10.8, 1, 1.3);
  benda("markas", 40, 8.2, "Meja verifikasi Satuan Atas: buka dan cocokkan bukti", { papan: "VERIFIKASI SATUAN ATAS" });
  kasiSiberNPC = tokoh(0x1e3a5f, 0x162436, 0x162436); kasiSiberNPC.position.set(40, 0, 10.8); kasiSiberNPC.rotation.y = Math.PI; kasiSiberNPC.userData.peran = "diam"; NPC.push(kasiSiberNPC); lencana(kasiSiberNPC, "KASI SIBER", "atas");
  kotakBuktiMeja = pasang(kotakBuktiForensik(), 40.1, 0.94, 9.6, 0.2); kotakBuktiMeja.visible = false;
  bangunForensik();
  gambarLayarMarkas();
}
function gambarLayarMarkas(hasil) {
  const g = layarMarkasCtx; if (!g) return;
  g.fillStyle = "#08111f"; g.fillRect(0, 0, 768, 384);
  g.fillStyle = "#93a4bd"; g.font = "600 26px ui-monospace, monospace"; g.fillText("MARKAS SATUAN ATAS · VERIFIKASI BUKTI", 24, 44);
  const st = hasil ? (hasil.cocok ? ["COCOK", "#3ee08f"] : ["TIDAK COCOK", "#ff5d6c"]) : KONVOI.ditahan ? [`DITAHAN DI ${KONVOI.ditahan.toUpperCase()}`, "#ff5d6c"] : S.berkas.diMarkas ? ["PAKET TIBA", "#f2c14e"] : KONVOI.aktif ? ["KONVOI DI JALAN", "#6aa8ff"] : ["MENUNGGU PAKET", "#5b6b85"];
  g.fillStyle = st[1]; g.font = "800 64px system-ui, sans-serif"; g.fillText(st[0], 24, 140);
  g.fillStyle = "#e6edf7"; g.font = "500 24px system-ui, sans-serif";
  (hasil?.baris || (S.berkas.bukti ? [`Paket ${S.berkas.bukti.nomor}`, `SHA-256 saat serah terima: ${S.berkas.bukti.sidik.slice(0, 24)}…`, S.berkas.lapsitMarkas ? "LAPSIT asli diterima: ditandatangani Dansat" : "LAPSIT: belum diterima"] : ["Belum ada paket bukti di perjalanan."]))
    .slice(0, 6).forEach((t, i) => g.fillText(t, 24, 200 + i * 32));
  layarMarkasTex.needsUpdate = true;
}
/** Konvoi berangkat setelah kurir menerima paket: truk melewati satu Pos Jaga yang memeriksa identitas kurir dan segel fisik. */
function mulaiKonvoi() {
  if (KONVOI.aktif || S.berkas.diMarkas || !truk) return;
  Object.assign(KONVOI, { aktif: true, t0: performance.now(), dicek: new Set() });
  kurirNPC.visible = false;
  catat("Kendaraan kurir berangkat ke Markas Satuan Atas lewat jalan berpos jaga.");
  suara.truk?.(true);
  gambarLayarMarkas();
}
function rantai(titik, ket, o = {}) {
  S.berkas.rantai = S.berkas.rantai || [];
  S.berkas.rantai.push({ waktu: new Date().toTimeString().slice(0, 8), titik, ket });
  riwayat(o.tahap || "Serah terima", `${titik}: ${ket}`, { segel: S.berkas.bukti?.nomorSegel, ...o });
}
/** Riwayat insiden kronologis: stempel waktu, penyerah, penerima, nomor segel, kamera yang merekam. */
function riwayat(tahap, ket, o = {}) {
  S.riwayat = S.riwayat || [];
  S.riwayat.push({ waktu: new Date().toTimeString().slice(0, 8), tahap, ket, dari: o.dari || "", ke: o.ke || "", segel: o.segel || "", cam: o.cam || "" });
  if (!$("#panel-riwayat").hidden) gambarRiwayat();
  if (CCTV.zoom >= 0) gambarZoom();
}
const POLA_RIWAYAT = [
  [/^Latihan .* dimulai|insiden genset dimulai/, "Deteksi awal", "CAM-03"],
  [/disegel, lalu/, "Bukti disegel, pemutusan", "CAM-03"],
  [/[Cc]ek fisik genset/, "Status genset: cek fisik", "CAM-01"],
  [/^UJI KESALAHAN/, "Status genset: DIMATIKAN", "CAM-01"],
  [/^Genset dinyalakan kembali/, "Status genset: menyala", "CAM-01"],
  [/^LAPSIT/, "LAPSIT", "CAM-03"],
  [/berangkat ke Markas/, "Kurir berangkat", "CAM-05"],
  [/dipulihkan setelah|dinormalkan setelah/, "Pemulihan", "CAM-03"],
  [/^Insiden( DDoS)? ditutup/, "Insiden ditutup", "CAM-03"],
];
function gambarRiwayat() {
  const t = $("#tabel-riwayat"); if (!t) return;
  const baris = (S.riwayat || []).slice().reverse();
  t.replaceChildren(...(baris.length ? baris.map((r) => { const tr = el("tr"); for (const v of [r.waktu, r.tahap, r.dari && r.ke ? `${r.dari} → ${r.ke}` : "–", r.segel || "–", r.cam || "–", r.ket]) tr.append(el("td", null, v)); return tr; })
    : [(() => { const tr = el("tr"); const td = el("td", "redup", "Belum ada kejadian. Mulai latihan di konsol."); td.colSpan = 6; tr.append(td); return tr; })()]));
}
function unduhRiwayat() {
  const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const csv = [["waktu", "tahap", "dari", "ke", "segel", "kamera", "keterangan"], ...(S.riwayat || []).map((r) => [r.waktu, r.tahap, r.dari, r.ke, r.segel, r.cam, r.ket])].map((b) => b.map(esc).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "riwayat-insiden-peragaan.csv"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
/** Kurir berjalan ke Ruang Dansat: Dansat memeriksa segel dan LAPSIT, memaraf, lalu kurir kembali ke kendaraan. */
const KURIR = { jalur: null, tahap: null, fase: 0 };
function kurirKeDansat() {
  if (KURIR.tahap || KONVOI.aktif || S.berkas.diMarkas) return;
  KURIR.tahap = "ke-dansat"; KURIR.jalur = hitungJalur(kurirNPC.position, new THREE.Vector3(-12, 0, 7.4)).slice(1);
  comms("Kurir", "Paket saya terima. Melapor ke Dansat untuk pemeriksaan segel sebelum berangkat.");
}
async function tibaKurir() {
  if (KURIR.tahap === "ke-dansat") {
    KURIR.tahap = "diperiksa"; hadapkan(kurirNPC, -12, 10.9);
    const lambat = tunda;
    comms("Kurir", `Lapor, Komandan. Kantong bukti ${S.berkas.bukti.nomorSegel} untuk Satuan Atas.`); await lambat(900);
    if (!S.berkas.dansat) {
      // LAPSIT dan bukti berangkat bersama: Kasi Siber butuh sidik jari di LAPSIT untuk mencocokkan citra flashdisk.
      KURIR.tahap = "tunggu-lapsit";
      comms("Dansat", "Tunggu. Kantong berangkat bersama LAPSIT yang sudah saya tanda tangani.");
      catat("Kurir menunggu di Ruang Dansat: LAPSIT bertanda tangan Dansat ikut ke Kasi Siber. Bawa LAPSIT ke Dansat.");
      await jalanNPC(kurirNPC, [[-13.3, 7.8]], 2.4); hadapkan(kurirNPC, -12, 10.9);
      while (KURIR.tahap === "tunggu-lapsit" && !S.berkas.dansat) await lambat(500);
      if (KURIR.tahap !== "tunggu-lapsit") return;                                                   // latihan diatur ulang
      KURIR.tahap = "diperiksa";
    }
    const pPeriksa = animasiDansatKantong();
    await lambat(1800); comms("Dansat", "LAPSIT sudah saya tanda tangani. Segel kantong utuh, nomornya cocok dengan berita acara.");
    await pPeriksa;
    comms("Dansat", "Saya paraf. Segera bawa ke Satuan Atas lewat jalan berpos jaga. Jangan berhenti di jalan."); await lambat(900);
    rantai("Dansat", `memeriksa segel ${S.berkas.bukti.nomorSegel}, memaraf berita acara, menyerahkan LAPSIT asli bertanda tangan`, { tahap: "Pemeriksaan Dansat", dari: "Kurir Barang Bukti", ke: "Dansat (periksa), kembali ke Kurir dengan LAPSIT" });
    catat("Dansat memeriksa segel dan memaraf; kurir membawa kantong bukti dan LAPSIT asli menuju kendaraan.");
    KURIR.tahap = "ke-truk"; KURIR.jalur = hitungJalur(kurirNPC.position, new THREE.Vector3(26.4, 0, 0.6)).slice(1);
  } else if (KURIR.tahap === "ke-truk") { KURIR.tahap = null; mulaiKonvoi(); }
  else if (KURIR.tahap === "ke-kasi-siber") {
    KURIR.tahap = "serah-kasi-siber"; kurirNPC.rotation.y = 0;
    const bkK = kurirNPC.userData.bagian, bkS = kasiSiberNPC.userData.bagian;
    bkK.lenganKanan.rotation.x = -1.15; bkS.lenganKanan.rotation.x = -1.05; bkS.lenganKiri.rotation.x = -0.8;
    const lambat = tunda;
    if (mapKurir?.visible) {
      bkK.lenganKiri.rotation.x = -1.15; comms("Kurir", `Lapor, menyerahkan LAPSIT ${S.berkas.bukti.nomor} bertanda tangan Dansat.`); await lambat(1300);
      mapKurir.visible = false; const L = kertasMarkas(); gambarKertas(L, { ttd: 1, stempel: true }); L.m.visible = true; suara.kertas?.({ x: 40, z: 9.9 });
      bkK.lenganKiri.rotation.x = 0; bkS.kepala.rotation.x = 0.4; S.berkas.lapsitMarkas = true; gambarLayarMarkas();
      comms("Kasi Siber", `LAPSIT diterima. Sidik jari tertulis ${S.berkas.bukti.sidik.slice(0, 12)}…, nanti dicocokkan dengan citra flashdisk.`); await lambat(1500);
      bkS.kepala.rotation.x = 0;
      rantai("Kasi Siber Satuan Atas", `menerima LAPSIT ${S.berkas.bukti.nomor} asli bertanda tangan Dansat dari kurir`, { tahap: "LAPSIT diterima Satuan Atas", dari: "Kurir Barang Bukti", ke: "Kasi Siber", cam: "CAM-09" });
    }
    comms("Kurir", `Menyerahkan paket bukti ${S.berkas.bukti.nomor} beserta berita acara. Segel fisik utuh.`); await lambat(1800);
    if (kotakBuktiKurir) kotakBuktiKurir.visible = false; if (kotakBuktiMeja) kotakBuktiMeja.visible = true; suara.serah();
    comms("Kasi Siber", `Paket ${S.berkas.bukti.nomor} diterima. Segel ${S.berkas.bukti.nomorSegel} utuh, siap dipasang ke pemblokir tulis.`); await lambat(1400);
    bkK.lenganKanan.rotation.x = 0; bkS.lenganKanan.rotation.x = 0; bkS.lenganKiri.rotation.x = 0;
    kurirNPC.position.set(41.1, 0, 8.4); kurirNPC.rotation.y = -Math.PI / 2;
    KURIR.tahap = null; S.berkas.diMarkas = true;
    rantai("Kasi Siber Satuan Atas", `menerima langsung paket ${S.berkas.bukti.nomor} dari kurir`, { tahap: "Diterima Satuan Atas", dari: "Kurir Barang Bukti", ke: "Kasi Siber", cam: "CAM-09" });
    setTimeout(forensikNPC, 900 / CEPAT_UJI);
    catat("Serah terima fisik selesai: Kasi Siber Satuan Atas menerima LAPSIT dan paket bukti. Bantu ia memverifikasi di meja (E).");
    gambarLayarMarkas(); perbaruiTugas();
  }
}
function gerakKurir(dt) {
  if (!KURIR.jalur || KURIR.tahap === "diperiksa" || KURIR.tahap === "serah-kasi-siber") return;
  const p = kurirNPC.position, [tx, tz] = KURIR.jalur[0], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), laju = (adaDarurat() || S.berkas.bukti ? 5.0 : 3.6) * CEPAT_UJI * dt;
  if (d <= Math.max(0.15, laju)) { KURIR.jalur.shift(); if (!KURIR.jalur.length) { KURIR.jalur = null; tibaKurir(); } return; }
  p.x += (dx / d) * laju; p.z += (dz / d) * laju; kurirNPC.rotation.y = Math.atan2(dx, dz);
  const fl = KURIR.fase; KURIR.fase += dt * 9; if (Math.floor(fl / Math.PI) !== Math.floor(KURIR.fase / Math.PI)) suara.langkahDi({ x: p.x, z: p.z }, 0.14);
  const b = kurirNPC.userData.bagian, sn = Math.sin(KURIR.fase); b.kakiKiri.rotation.x = sn * 0.6; b.kakiKanan.rotation.x = -sn * 0.6; b.lenganKiri.rotation.x = -sn * 0.4;
}
async function cekPos(pos) {
  // Pos jaga TIDAK menghitung sidik jari digital: penjaga memeriksa surat jalan, segel fisik kantong bukti, lalu mencatat di buku pos.
  KONVOI.berhenti = performance.now(); suara.truk?.(false);
  const lambat = tunda;
  const bk = S.berkas.bukti, utuh = bk && !bk.segelRusak, langkah = [
    "memeriksa identitas kurir dan surat jalan",
    `memeriksa segel fisik ${bk?.nomorSegel || "-"} pada kantong bukti`,
    utuh ? "segel utuh; dicatat di buku pos: jam, nomor segel, nama kurir" : "SEGEL RUSAK: kantong pernah dibuka. Kendaraan ditahan, komandan pos dihubungi",
  ];
  for (const t of langkah) { radioPos(pos.nama, t, utuh || t !== langkah[2]); await lambat(1300); }
  catat(`${pos.nama}: ${utuh ? `segel ${bk.nomorSegel} utuh, tercatat di buku pos` : "segel rusak, kendaraan ditahan"}.`);
  rantai(pos.nama, utuh ? `segel ${bk.nomorSegel} utuh, dicatat di buku pos` : "SEGEL RUSAK, kendaraan ditahan", { tahap: "Pemeriksaan Pos Jaga", dari: "Kurir Barang Bukti", ke: "Petugas Pos Jaga (periksa)", cam: "CAM-07" });
  if (!utuh) { KONVOI.aktif = false; KONVOI.ditahan = pos.nama; gambarLayarMarkas(); suara.tolak(); return; }
  pos.buka = 1; suara.palang?.(); await lambat(1200);
  KONVOI.t0 += performance.now() - KONVOI.berhenti; KONVOI.berhenti = 0; suara.truk?.(true);
}
function radioPos(nama, teks, ok = true) {
  const r = $("#radio"); r.replaceChildren(el("b", null, `${nama}: `), document.createTextNode(teks)); r.classList.toggle("tolak", !ok); r.hidden = false;
  clearTimeout(radio.t); radio.t = setTimeout(() => { r.hidden = true; }, 5000); suara.radio?.();
}
function gerakKonvoi(dt, sekarang) {
  if (!KONVOI.aktif || KONVOI.berhenti) return;
  const durasi = 11000 / (typeof CEPAT_UJI === "number" ? CEPAT_UJI : 1), p = Math.min(1, (sekarang - KONVOI.t0) / durasi);
  let x = 27.3 + (38.5 - 27.3) * p;
  // Bingkai yang lambat tidak boleh melompati pos jaga: konvoi berhenti tepat di pos yang belum memeriksa.
  const pos = KONVOI.pos.find((q) => x >= q.x && !KONVOI.dicek.has(q.nama));
  if (pos) { x = pos.x; KONVOI.t0 = sekarang - durasi * ((pos.x - 27.3) / (38.5 - 27.3)); }
  truk.position.x = x;
  for (const q of KONVOI.pos) { const ingin = q.buka ? -Math.PI / 2 + 0.05 : 0; q.palang.rotation.x += (ingin - q.palang.rotation.x) * Math.min(1, dt * 3); }
  if (pos) { KONVOI.dicek.add(pos.nama); cekPos(pos); return; }
  if (p >= 1 && KONVOI.aktif) {
    KONVOI.aktif = false; suara.truk?.(false);
    // Kurir turun dari kendaraan membawa koper bukti dan berjalan ke Kasi Siber Satuan Atas.
    kurirNPC.visible = true; kurirNPC.position.set(38.5, 0, 0.4); if (kotakBuktiKurir) kotakBuktiKurir.visible = true;
    KURIR.tahap = "ke-kasi-siber"; KURIR.jalur = [[40, 1.8], [40, 4.0], [40, 8.2]];
    comms("Kurir", "Kendaraan tiba di Markas Satuan Atas. Membawa koper bukti ke Kasi Siber.");
    catat("Kurir turun dari kendaraan membawa paket bukti menuju Kasi Siber Satuan Atas."); gambarLayarMarkas();
    riwayat("Tiba di Satuan Atas", "kendaraan tiba; kurir turun membawa koper bukti ke pintu Markas", { segel: S.berkas.bukti?.nomorSegel, cam: "CAM-08" });
  }

}
/** Peran Kasi Siber Satuan Atas: prosedur penerimaan bukti bertahap, tidak sekali klik. */
const VERIF = { langkah: 0, hasil: {}, sibuk: false };
async function verifikasiMarkas() {
  const bk = S.berkas.bukti;
  if (!S.berkas.diMarkas || !bk) {
    jelaskan({ tempat: "Markas Satuan Atas · meja verifikasi", judul: /kasi-siber/.test(KURIR.tahap || "") ? "Kurir sedang menyerahkan koper ke Kasi Siber" : KONVOI.aktif ? "Kendaraan kurir masih di jalan" : KONVOI.ditahan ? `Kendaraan ditahan di ${KONVOI.ditahan}` : "Belum ada paket",
      isi: [KONVOI.ditahan ? "Segel kantong bukti rusak saat diperiksa di pos jaga. Paket tidak diteruskan; komandan pos melapor ke tim forensik." : "Paket bukti tiba di sini setelah diserahkan ke kurir di gerbang timur."] });
    return;
  }
  Object.assign(VERIF, { langkah: 0, hasil: {}, sibuk: false });
  $("#panel-verif").hidden = false; DUNIA.jeda = true; gambarVerif();
  setTimeout(() => $("#verif-lanjut").focus(), 0);
}
const LANGKAH_VERIF = [
  { judul: "Terima kantong dan periksa segel", async jalan(bk) {
      const ok = !bk.segelRusak;
      const jejak = (S.berkas.rantai || []).map((r) => `${r.waktu} ${r.titik}`).join(" → ");
      return { ok, teks: `${ok ? `Segel ${bk.nomorSegel} utuh; nomor berita acara ${bk.nomor} sama dengan surat jalan kurir.` : `Segel ${bk.nomorSegel} RUSAK. Lanjutkan pemeriksaan untuk mendokumentasikan kerusakan.`} Rantai penguasaan: ${jejak}.` }; } },
  { judul: "Pasang pemblokir tulis (write-blocker)", async jalan() {
      return { ok: true, teks: "Media bukti dibaca lewat pemblokir tulis. Tanpa itu, sekadar mencolokkan media bisa mengubah metadata dan merusak nilai bukti." }; } },
  { judul: "Hitung ulang SHA-256 seluruh paket", async jalan(bk, maju) {
      const buf = await bk.blob.arrayBuffer();
      for (let i = 1; i <= 40; i++) { maju(i / 40); await new Promise((r) => setTimeout(r, 90 / (typeof CEPAT_UJI === "number" ? CEPAT_UJI : 1))); }
      const sidik = await sha256Hex(buf); VERIF.sidik = sidik;
      return { ok: true, teks: `Selesai: ${sidik.slice(0, 32)}… Di lapangan, berkas bukti genset sekitar 186 MB (rekaman Modbus, log, konfigurasi); membacanya lewat pemblokir tulis bisa makan beberapa menit. Di sini dipercepat.` }; } },
  { judul: "Bandingkan dengan berita acara dan MANIFEST", async jalan(bk) {
      let ok = VERIF.sidik === bk.sidik; const rinci = [];
      if (mandiri()) {
        const teks = new TextDecoder().decode(await bk.blob.arrayBuffer());
        for (const [, hash, nama] of teks.matchAll(/^ {2}([0-9a-f]{64}) {2}(\S+)$/gm)) {
          const awal = teks.indexOf(`----- ${nama} -----\n`), mulai = awal + nama.length + 13, akhir = teks.indexOf("\n----- ", mulai);
          const cocok = awal >= 0 && (await sha256Hex(new TextEncoder().encode(teks.slice(mulai, akhir < 0 ? undefined : akhir)))) === hash;
          ok = ok && cocok; rinci.push(`${cocok ? "✓" : "✗"} ${nama}`);
        }
      }
      VERIF.cocok = ok;
      return { ok, teks: `${VERIF.sidik === bk.sidik ? "Sidik jari paket SAMA dengan catatan serah terima." : "Sidik jari paket BERBEDA dari catatan serah terima."}${rinci.length ? ` MANIFEST: ${rinci.join(", ")}.` : " Isi paket server adalah amplop terenkripsi; yang dicocokkan sidik jari paketnya."}` }; } },
  { judul: "Buka amplop dengan kunci privat satuan atasan", async jalan() {
      return { ok: VERIF.cocok, teks: VERIF.cocok ? "Diperagakan. Di satuan sungguhan: python3 tools/brankas.py periksa (tanpa kunci), lalu dibuka dengan kunci privat yang tidak pernah ada di posko." : "Tidak dibuka: bukti yang sidik jarinya berbeda tidak boleh diolah." }; } },
  { judul: "Tanda tangan berita acara penerimaan", async jalan(bk) {
      return { ok: VERIF.cocok, teks: VERIF.cocok ? `Berita acara penerimaan ${bk.nomor} ditandatangani (diperagakan). Rantai penguasaan: ${(S.berkas.rantai || []).map((r) => r.titik).join(" → ")}.` : "Berita acara penolakan dibuat; kejadian ini menjadi insiden baru." }; } },
];
function gambarVerif() {
  const ol = $("#verif-daftar");
  ol.replaceChildren(...LANGKAH_VERIF.map((l, i) => {
    const h = VERIF.hasil[i], li = el("li", h ? (h.ok ? "ok" : "gagal") : i === VERIF.langkah ? "kini" : "");
    li.append(el("b", null, l.judul)); if (h) li.append(el("span", "kecil", h.teks));
    if (i === VERIF.langkah && VERIF.sibuk) { const bar = el("div", "verif-bar"); bar.append(el("div", "verif-isi")); li.append(bar); }
    return li;
  }));
  const selesai = VERIF.langkah >= LANGKAH_VERIF.length;
  $("#verif-lanjut").textContent = selesai ? "Tutup (Enter)" : VERIF.sibuk ? "Sedang berjalan…" : `Jalankan langkah ${VERIF.langkah + 1} (Enter)`;
  $("#verif-lanjut").disabled = VERIF.sibuk;
}
async function lanjutVerif() {
  if (VERIF.sibuk) return;
  if (VERIF.langkah >= LANGKAH_VERIF.length) { tutupVerif(); return; }
  const bk = S.berkas.bukti, i = VERIF.langkah;
  VERIF.sibuk = true; gambarVerif(); suara.interaksi();
  const h = await LANGKAH_VERIF[i].jalan(bk, (f) => { const e = document.querySelector("#verif-daftar .verif-isi"); if (e) e.style.width = `${Math.round(f * 100)}%`; if (Math.random() < 0.3) suara.ketik(); });
  VERIF.hasil[i] = h; VERIF.langkah++; VERIF.sibuk = false; gambarVerif();
  suara[h.ok ? "bip" : "tolak"]();
  if (VERIF.langkah >= LANGKAH_VERIF.length) {
    const cocok = !!VERIF.cocok;
    gambarLayarMarkas({ cocok, baris: [`Paket ${bk.nomor}`, `Serah terima : ${bk.sidik.slice(0, 30)}…`, `Hitung ulang: ${(VERIF.sidik || "").slice(0, 30)}…`, cocok ? "Berita acara penerimaan ditandatangani" : "Bukti ditolak"] });
    suara[cocok ? "terima" : "tolak"]();
    rantai("Kasi Siber Satuan Atas", cocok ? "sidik jari dan MANIFEST cocok; berita acara penerimaan ditandatangani" : "sidik jari BERBEDA; bukti ditolak", { tahap: "Verifikasi Satuan Atas", dari: "Kasi Siber", ke: "Kasi Siber", cam: "CAM-10" });
    if (cocok && !S.berkas.diverifikasi) { S.berkas.diverifikasi = true; S.poin = (S.poin || 0) + 20; catatPoin(); kilatPoin(); }
    catat(`Markas Satuan Atas: paket ${bk.nomor} ${cocok ? "diterima utuh" : "ditolak"} setelah ${LANGKAH_VERIF.length} langkah pemeriksaan.`);
  }
}
function tutupVerif() { $("#panel-verif").hidden = true; DUNIA.jeda = false; document.activeElement?.blur(); }
function ayunPintuRak(dt, sekarang) {
  const p = pemain.position;
  for (const r of RAK_PINTU) {
    const buka = Math.hypot(r.position.x - p.x, r.position.z + 0.45 - p.z) < 2.3 ? -1.75 : 0;
    const e = r.userData.pintu; e.rotation.y += (buka - e.rotation.y) * Math.min(1, dt * 5);
  }
  if (bahanPortJaringan) {
    const banjir = !!insiden("ddos") && !selesai(1, "ddos");
    bahanPortJaringan.color.set(banjir ? (Math.sin(sekarang / 90) > 0 ? 0xff3344 : 0x551018) : insiden("ddos") ? 0xf2c14e : 0x3ee08f);
  }
}
// ------------------------------------------------------------------ CCTV 10 kanal dan dinding pantau (peragaan: kamera di dalam simulator)
const CCTV = { kam: [], rt: [], model: [], ubin: [], dinding: null, label: null, i: 0, zoom: -1, tLabel: 0 };
const DAFTAR_CAM = [
  { id: "CAM-01", nama: "Genset & kelistrikan RS Kesdam", pos: [6.8, 3.1, 3.6], lihat: [13.5, 0.6, 10.5] },
  { id: "CAM-02", nama: "Ruang Server · Brankas Bukti", pos: [6.8, 3.1, -3.6], lihat: [15.5, 0.6, -10.5] },
  { id: "CAM-03", nama: "Posko SOC", pos: [-21.3, 3.3, -3.6], lihat: [-13, 0.6, -11.5] },
  { id: "CAM-04", nama: "Koridor utama", pos: [-21.4, 3.0, 0], lihat: [6, 0.4, 0] },
  { id: "CAM-05", nama: "Keberangkatan kurir · Gerbang Timur", pos: [21.6, 3.2, -3.4], lihat: [27, 0.6, 0] },
  { id: "CAM-06", nama: "Rute kurir", pos: [29.4, 3.4, 3.6], tiang: true, lihat: [34, 0.5, -1.5] },
  { id: "CAM-07", nama: "Pos Jaga", pos: [35.2, 3.4, 3.2], tiang: true, lihat: [36.2, 0.6, -2.8] },
  { id: "CAM-08", nama: "Pintu masuk Markas", pos: [43.2, 3.4, 0.6], tiang: true, lihat: [40, 0.9, 4.2] },
  { id: "CAM-09", nama: "Ruang serah terima · Markas", pos: [43.6, 3.0, 4.5], lihat: [40, 0.8, 9.6] },
  { id: "CAM-10", nama: "Meja forensik · Satuan Atas", pos: [39.6, 2.9, 4.5], lihat: [37.1, 0.85, 7.5] },
];
function bangunCCTV() {
  const [rw, rh] = S.kualitas === "rendah" ? [192, 120] : [256, 160];
  for (const d of DAFTAR_CAM) {
    const pos = new THREE.Vector3(...d.pos), lihat = new THREE.Vector3(...d.lihat), arah = lihat.clone().sub(pos).normalize();
    const c = new THREE.PerspectiveCamera(70, rw / rh, 0.1, 70); c.position.copy(pos).addScaledVector(arah, 0.3); c.lookAt(lihat); CCTV.kam.push(c);
    const rt = new THREE.WebGLRenderTarget(rw, rh); rt.texture.colorSpace = THREE.SRGBColorSpace; CCTV.rt.push(rt);
    if (d.tiang) { pasang(tiangCCTV(d.pos[1] - 0.12), d.pos[0], 0, d.pos[2]); tabrak(d.pos[0], d.pos[2], 0.35, 0.35); }
    const m = kameraCCTV(); m.position.copy(pos); m.lookAt(lihat); scene.add(m); CCTV.model.push(m);
  }
  // Dinding pantau di dinding timur Posko SOC: 5 × 2 kanal, label dan REC di lapisan kanvas.
  const lu = 0.84, tu = 0.52, sela = 0.05, kepala = 0.2, W = lu * 5 + sela * 4, H = tu * 2 + sela, zc = -5.75, yc = 2.1;
  const g = new THREE.Group(); scene.add(g); CCTV.dinding = g;
  kotak(0.08, H + kepala + 0.16, W + 0.16, 0x05080d, -6.19, yc + kepala / 2, zc);
  DAFTAR_CAM.forEach((d, i) => {
    const col = i % 5, row = Math.floor(i / 5);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(lu, tu), new THREE.MeshBasicMaterial({ map: CCTV.rt[i].texture, toneMapped: false }));
    m.rotation.y = -Math.PI / 2; m.position.set(-6.24, yc + (row ? -1 : 1) * (tu + sela) / 2, zc - W / 2 + lu / 2 + col * (lu + sela));
    m.userData.cam = i; g.add(m); CCTV.ubin.push(m);
  });
  const PX = 240, c = document.createElement("canvas"); c.width = Math.round(W * PX); c.height = Math.round((H + kepala) * PX);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const lap = new THREE.Mesh(new THREE.PlaneGeometry(W, H + kepala), new THREE.MeshBasicMaterial({ map: tx, transparent: true, toneMapped: false, depthWrite: false }));
  lap.rotation.y = -Math.PI / 2; lap.position.set(-6.25, yc + kepala / 2, zc); g.add(lap);
  CCTV.label = { k: c.getContext("2d"), tx, PX, lu, tu, sela, kepala, w: c.width, h: c.height };
  benda("videowall", -8.0, -7.6, "Dinding pantau CCTV 10 kanal: pilih kanal", { papan: "CCTV · 10 KANAL" });
}
function gambarLabelCCTV(sekarang) {
  const L = CCTV.label; if (!L) return; CCTV.tLabel = sekarang;
  const { k, PX } = L, nyala = Math.floor(sekarang / 600) % 2 === 0, jam = new Date().toTimeString().slice(0, 8);
  k.clearRect(0, 0, L.w, L.h);
  k.fillStyle = "rgba(4,10,18,.95)"; k.fillRect(0, 0, L.w, L.kepala * PX);
  k.fillStyle = "#3ee08f"; k.font = "700 26px ui-monospace, monospace"; k.textBaseline = "middle";
  k.fillText(`NVR POSKO · 10 KANAL CCTV · ${jam}`, 12, L.kepala * PX / 2);
  k.fillStyle = "#93a4bd"; k.font = "600 20px system-ui, sans-serif"; k.textAlign = "right"; k.fillText("Klik kanal atau tekan C untuk memperbesar · peragaan", L.w - 12, L.kepala * PX / 2); k.textAlign = "left";
  DAFTAR_CAM.forEach((d, i) => {
    const x = (i % 5) * (L.lu + L.sela) * PX, y = (L.kepala + Math.floor(i / 5) * (L.tu + L.sela)) * PX;
    k.fillStyle = "rgba(0,0,0,.6)"; k.fillRect(x + 6, y + 6, Math.min(L.lu * PX - 12, 16 + k.measureText(d.nama).width * 0.9 + 80), 30);
    k.fillStyle = "#e6edf7"; k.font = "700 18px ui-monospace, monospace"; k.fillText(d.id, x + 12, y + 21);
    k.fillStyle = "#cbd5e1"; k.font = "500 14px system-ui, sans-serif"; k.fillText(d.nama, x + 86, y + 21);
    k.fillStyle = nyala ? "#ff2a3c" : "#5a1018"; k.beginPath(); k.arc(x + L.lu * PX - 52, y + L.tu * PX - 18, 7, 0, Math.PI * 2); k.fill();
    k.fillStyle = "#ffffff"; k.font = "700 15px ui-monospace, monospace"; k.fillText("REC", x + L.lu * PX - 40, y + L.tu * PX - 17);
    if (RS.blackout && (i === 0 || i === 3)) { k.fillStyle = "rgba(255,42,60,.85)"; k.fillRect(x + 6, y + L.tu * PX - 34, 118, 26); k.fillStyle = "#fff"; k.font = "700 14px system-ui"; k.fillText("DAYA DARURAT", x + 12, y + L.tu * PX - 20); }
  });
  L.tx.needsUpdate = true;
  if (CCTV.zoom >= 0) $("#cctv-waktu").textContent = `${jam} WIB`;
}
/** Penanda antarmuka (label benda, cincin, garis tuntunan, gelembung peran) tidak ikut terekam kamera CCTV; pelat nama di dada tetap terekam karena bagian dari seragam. */
function sembunyiUI(ya) {
  if (ya) CCTV.simpan = [...Object.values(BENDA).map((b) => b.papanSprite), cincinDekat, tandaKlik, titikJalur, cincin, ...LENCANA].map((o) => [o, o.visible]);
  for (const [o, v] of CCTV.simpan || []) o.visible = ya ? false : v;
}
function perbaruiCCTV(sekarang) {
  if (!CCTV.kam.length) return;
  if (CEPAT_UJI > 1) { if (sekarang - (CCTV.tUji || 0) < 1200) return; CCTV.tUji = sekarang; }      // uji otomatis di GPU perangkat lunak: hemat
  const n = S.kualitas === "rendah" || CEPAT_UJI > 1 ? 1 : 2, bayang = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false; CCTV.dinding.visible = false; sembunyiUI(true);
  for (let j = 0; j < n; j++) { CCTV.i = (CCTV.i + 1) % CCTV.kam.length; if (CCTV.i === CCTV.zoom) continue; renderer.setRenderTarget(CCTV.rt[CCTV.i]); renderer.render(scene, CCTV.kam[CCTV.i]); }
  renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = bayang; CCTV.dinding.visible = true; sembunyiUI(false);
  if (sekarang - CCTV.tLabel > 500) gambarLabelCCTV(sekarang);
}
function bukaCCTV(i = 0) {
  if (CCTV.zoom >= 0) { const c0 = CCTV.kam[CCTV.zoom]; c0.aspect = CCTV.rt[0].width / CCTV.rt[0].height; c0.updateProjectionMatrix(); }
  CCTV.zoom = (i + CCTV.kam.length) % CCTV.kam.length;
  const c = CCTV.kam[CCTV.zoom]; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix();
  $("#cctv-zoom").hidden = false; DUNIA.jeda = true; document.body.classList.add("mode-cctv"); gambarZoom(); suara.interaksi();
}
function tutupCCTV() {
  const c = CCTV.kam[CCTV.zoom]; if (c) { c.aspect = CCTV.rt[0].width / CCTV.rt[0].height; c.updateProjectionMatrix(); }
  CCTV.zoom = -1; $("#cctv-zoom").hidden = true; DUNIA.jeda = false; document.body.classList.remove("mode-cctv"); document.activeElement?.blur();
}
function gambarZoom() {
  const d = DAFTAR_CAM[CCTV.zoom]; if (!d) return;
  $("#cctv-judul").textContent = `${d.id} · ${d.nama}`;
  $("#cctv-kanal").replaceChildren(...DAFTAR_CAM.map((x, i) => { const b = el("button", `tombol kecil${i === CCTV.zoom ? " aktif" : ""}`, x.id); b.type = "button"; b.title = x.nama; b.addEventListener("click", () => bukaCCTV(i)); return b; }));
  const rek = (S.riwayat || []).filter((r) => r.cam === d.id).slice(-4).reverse();
  $("#cctv-log").replaceChildren(...(rek.length ? rek.map((r) => el("li", null, `${r.waktu} · ${r.tahap}${r.segel ? ` · segel ${r.segel}` : ""}`)) : [el("li", "redup", "Belum ada peristiwa rantai bukti terekam di kanal ini.")]));
}

// ------------------------------------------------------------------ Meja forensik Satuan Atas: pemblokir tulis, Analis Forensik, terminal (peragaan)
const FORENSIK = { sesi: 0, jalan: false, hasil: null, npc: null, laptop: null, wb: null, usb: null, kabel: [], layar: null, baris: [] };
const LANGKAH_FORENSIK = [
  { judul: "Ambil media bukti dari koper bersegel" },
  { judul: "Pasang pemblokir tulis ke laptop, lalu media bukti ke pemblokir" },
  { judul: "Verifikasi perangkat & proteksi tulis (RO=1)", cmd: "lsblk -o NAME,SIZE,RO,MODEL" },
  { judul: "Akuisisi citra bit-stream & hash SHA-256", cmd: "dcfldd if=/dev/sdb of=/evidence/citra_bukti.dd hash=sha256 hashlog=/evidence/citra.sha256" },
  { judul: "Cocokkan hash dengan catatan LAPSIT posko", cmd: "sha256sum -c /evidence/bukti.sha256" },
  { judul: "Pengesahan hasil verifikasi Satuan Atas", cmd: (bk) => `verify-lapsit --seal-id ${bk.nomorSegel} --hash-log /evidence/citra.sha256` },
];
const cmdForensik = (i, bk) => { const c = LANGKAH_FORENSIK[i].cmd; return typeof c === "function" ? c(bk) : c; };
/** Keluaran perintah forensik. Sidik jari dihitung sungguhan oleh peramban dari isi paket; alat verify-lapsit adalah alat peragaan. */
function keluaranForensik(i, bk, sidik, segelUtuh = !bk.segelRusak) {
  const cocok = sidik === bk.sidik;
  if (i === 2) return ["NAME     SIZE RO MODEL", "sda    476.9G  0 SSD-LAPTOP-FORENSIK", "sdb      7.5G  1 MEDIA-BUKTI (via pemblokir tulis)", "└─sdb1   7.5G  1", "# RO=1: media bukti hanya bisa dibaca."];
  if (i === 3) return ["256 blocks (8Mb) written.", "512 blocks (16Mb) written.", "…", "Total (sha256): " + sidik, "# Peragaan: isi media = paket bukti; sidiknya dihitung sungguhan oleh peramban."];
  if (i === 4) return [`# bukti.sha256 berisi sidik jari paket dari LAPSIT/berita acara posko (${bk.sidik.slice(0, 16)}…)`, cocok ? "/evidence/citra_bukti.dd: OK" : "/evidence/citra_bukti.dd: FAILED", ...(cocok ? [] : ["sha256sum: WARNING: 1 computed checksum did NOT match"])];
  if (i === 5) {
    const valid = cocok && segelUtuh;
    return [`Segel fisik   : ${bk.nomorSegel}  ${segelUtuh ? "UTUH" : "RUSAK"}`, `Sidik LAPSIT  : ${bk.sidik.slice(0, 32)}…`, `Sidik citra   : ${sidik.slice(0, 32)}…`,
      `INTEGRITY     : ${valid ? "VALID" : "INVALID"}`, valid ? `LAPSIT ${bk.nomor}: TERVERIFIKASI Satuan Atas` : "Bukti DITOLAK: amplop tidak dibuka, berita acara penolakan dibuat.",
      "# verify-lapsit = alat peragaan. Di Nusantara Shield sungguhan: python3 tools/brankas.py periksa, lalu amplop dibuka dengan kunci privat Satuan Atas."];
  }
  return [];
}
function bangunForensik() {
  pasang(mejaKerja(1.6, layarGrafik.bahan, 0), 37.0, 0, 7.4, Math.PI / 2); tabrak(37.0, 7.4, 1.1, 1.6);
  pasang(kursi(), 38.15, 0, 7.35, Math.PI / 2);
  const c = document.createElement("canvas"); c.width = 512; c.height = 320;
  FORENSIK.layar = { k: c.getContext("2d"), tx: new THREE.CanvasTexture(c) }; FORENSIK.layar.tx.colorSpace = THREE.SRGBColorSpace;
  FORENSIK.laptop = pasang(laptopForensik(FORENSIK.layar.tx), 37.0, 0.81, 7.15, Math.PI / 2); FORENSIK.laptop.scale.setScalar(2.1);
  FORENSIK.wb = pasang(pemblokirTulis(), 37.05, 0.81, 7.98, Math.PI / 2); FORENSIK.wb.scale.setScalar(2.6);
  FORENSIK.usb = flashdiskBukti(); FORENSIK.usb.scale.setScalar(2.2); FORENSIK.usb.visible = false; scene.add(FORENSIK.usb);
  const garis = (a, b) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(37.0, 0.815, (a[2] + b[2]) / 2), new THREE.Vector3(...b)]), new THREE.LineBasicMaterial({ color: 0x0b0f16 })); l.visible = false; scene.add(l); return l; };
  FORENSIK.kabel = [garis([37.05, 0.86, 7.82], [37.05, 0.84, 7.42]), garis([37.05, 0.86, 8.14], [37.05, 0.86, 8.3])];
  const n = tokoh(0x4a3a6b, 0x23202f, 0x2a2440); n.position.set(42.6, 0, 6.0); n.rotation.y = -Math.PI / 2; n.userData.peran = "diam"; NPC.push(n);
  lencana(n, "ANALIS FORENSIK", "atas"); FORENSIK.npc = n;
  benda("forensik", 38.9, 6.3, "Meja forensik: tonton Analis Forensik atau praktik sendiri", { papan: "MEJA FORENSIK · WRITE-BLOCKER" });
  layarForensik();
}
function layarForensik() {
  const L = FORENSIK.layar; if (!L) return; const k = L.k;
  k.fillStyle = "#050b14"; k.fillRect(0, 0, 512, 320);
  k.fillStyle = "#1e293b"; k.fillRect(0, 0, 512, 26); k.fillStyle = "#93a4bd"; k.font = "600 15px ui-monospace, monospace"; k.fillText("forensik@satuan-atas: ~", 10, 18);
  k.font = "14px ui-monospace, monospace";
  const b = FORENSIK.baris.slice(-15);
  b.forEach((t, i) => { k.fillStyle = { "t-gagal": "#ff5d6c", "t-ok": "#3ee08f", "t-cmd": "#5eead4", "t-catatan": "#93a4bd" }[kelasBaris(t)] || "#e2e8f0"; k.fillText(t.slice(0, 60), 10, 46 + i * 18); });
  if (!b.length) { k.fillStyle = "#3ee08f"; k.fillText("Menunggu media bukti…", 10, 60); }
  L.tx.needsUpdate = true;
}
function kelasBaris(t) { return /FAILED|INVALID|DITOLAK|RUSAK|WARNING|did NOT|TIDAK/.test(t) ? "t-gagal" : /: OK$|VALID|TERVERIFIKASI|UTUH|RO=1|menyala/.test(t) ? "t-ok" : /^\S+@\S+:~\$/.test(t) ? "t-cmd" : /^#/.test(t) ? "t-catatan" : ""; }
function warnaiTerminal(o, baris) { o.replaceChildren(...baris.map((t) => el("span", kelasBaris(t), `${t}\n`))); o.scrollTop = o.scrollHeight; }
function segarDok() { warnaiTerminal($("#fd-terminal"), FORENSIK.baris); layarForensik(); }
function cetakForensik(t) { FORENSIK.baris.push(t); segarDok(); }
function langkahDok(i) {
  FORENSIK.i = i;
  $("#fd-langkah").replaceChildren(...LANGKAH_FORENSIK.map((l, j) => el("li", j < i ? "selesai" : j === i ? "kini" : "", l.judul)));
}
function ledWB(daya, ro) { FORENSIK.wb.userData.ledDaya.emissive.setHex(daya ? 0x3ee08f : 0x0a140e); FORENSIK.wb.userData.ledRO.emissive.setHex(ro ? 0xf2c14e : 0x0a140e); }
const PEJALAN = new Set();
function jalanNPC(t, jalur, laju = 2.6) { return new Promise((ok) => PEJALAN.add({ t, jalur: jalur.map((p) => [...p]), laju, ok, fase: 0 })); }
function gerakPejalan(dt) {
  for (const j of PEJALAN) {
    const p = j.t.position, [tx, tz] = j.jalur[0], dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), l = j.laju * CEPAT_UJI * dt, b = j.t.userData.bagian;
    if (d <= Math.max(0.06, l)) { p.x = tx; p.z = tz; j.jalur.shift(); if (!j.jalur.length) { PEJALAN.delete(j); b.kakiKiri.rotation.x = b.kakiKanan.rotation.x = 0; j.ok(); } continue; }
    p.x += (dx / d) * l; p.z += (dz / d) * l; j.t.rotation.y = Math.atan2(dx, dz);
    const fl = j.fase; j.fase += dt * 9; const sn = Math.sin(j.fase);
    if (Math.floor(fl / Math.PI) !== Math.floor(j.fase / Math.PI)) suara.langkahDi({ x: p.x, z: p.z }); b.kakiKiri.rotation.x = sn * 0.6; b.kakiKanan.rotation.x = -sn * 0.6;
  }
}
/** Analis Forensik bekerja sendiri begitu Kasi Siber menerima koper: ambil media, pasang pemblokir tulis, duduk, mengetik empat perintah. */
async function forensikNPC() {
  const bk = S.berkas.bukti; if (FORENSIK.jalan || !bk || !S.berkas.diMarkas) return;
  FORENSIK.jalan = true; const sesi = ++FORENSIK.sesi, n = FORENSIK.npc, b = n.userData.bagian;
  const tunggu = tunda, batal = () => sesi !== FORENSIK.sesi;
  FORENSIK.baris = []; $("#forensik-dok").hidden = false; langkahDok(0); cetakForensik(`# Paket ${bk.nomor} · segel ${bk.nomorSegel}`);
  comms("Kasi Siber", `Analis Forensik, proses paket ${bk.nomor} lewat pemblokir tulis. Jangan dicolok langsung ke laptop.`);
  await jalanNPC(n, [[42.6, 8.45], [40.3, 8.45]]); if (batal()) return;
  n.rotation.y = 0; b.lenganKanan.rotation.x = -1.25; await tunggu(1100); if (batal()) return;
  b.lenganKanan.add(FORENSIK.usb); FORENSIK.usb.position.set(0.05, -0.64, 0.1); FORENSIK.usb.rotation.set(0, 0, 0); FORENSIK.usb.visible = true; b.lenganKanan.rotation.x = -0.45;
  rantai("Analis Forensik Satuan Atas", `menerima media bukti dari koper ${bk.nomorSegel} untuk akuisisi`, { tahap: "Ke meja forensik", dari: "Kasi Siber", ke: "Analis Forensik", cam: "CAM-10" });
  langkahDok(1);
  await jalanNPC(n, [[39.2, 7.95], [37.75, 7.95]]); if (batal()) return;
  n.rotation.y = -Math.PI / 2; b.lenganKiri.rotation.x = -1.3; b.lenganKanan.rotation.x = -1.3; await tunggu(1000); if (batal()) return;
  FORENSIK.kabel[0].visible = true; ledWB(true, false); suara.bip(); cetakForensik("[pemblokir tulis] terhubung ke laptop · DAYA menyala"); await tunggu(900); if (batal()) return;
  scene.add(FORENSIK.usb); FORENSIK.usb.position.set(37.05, 0.87, 8.34); FORENSIK.usb.rotation.set(0, Math.PI / 2, 0); FORENSIK.kabel[1].visible = true;
  ledWB(true, true); suara.segel(); cetakForensik("[pemblokir tulis] media bukti terpasang · LED RO (baca saja) menyala");
  b.lenganKiri.rotation.x = b.lenganKanan.rotation.x = 0; await tunggu(700); if (batal()) return;
  await jalanNPC(n, [[38.1, 7.35]]); if (batal()) return;
  n.rotation.y = -Math.PI / 2; b.kakiKiri.rotation.x = b.kakiKanan.rotation.x = -1.45; n.position.y = -0.32; n.userData.peran = "mengetik";
  const sidik = await sha256Hex(await bk.blob.arrayBuffer());
  for (let i = 2; i < LANGKAH_FORENSIK.length; i++) {
    langkahDok(i); const cmd = cmdForensik(i, bk);
    FORENSIK.baris.push("forensik@satuan-atas:~$ ");
    for (let j = 0; j < cmd.length; j += 3) { if (batal()) return; FORENSIK.baris[FORENSIK.baris.length - 1] = `forensik@satuan-atas:~$ ${cmd.slice(0, j + 3)}`; segarDok(); if (j % 9 === 0) suara.ketik(); await tunggu(55); }
    await tunggu(i === 3 ? 2200 : 900); if (batal()) return;
    for (const t of keluaranForensik(i, bk, sidik)) { cetakForensik(t); await tunggu(160); }
    await tunggu(700);
  }
  if (batal()) return;
  langkahDok(LANGKAH_FORENSIK.length);
  const cocok = sidik === bk.sidik && !bk.segelRusak;
  n.userData.peran = "diam"; n.position.y = 0; b.kakiKiri.rotation.x = b.kakiKanan.rotation.x = 0; b.lenganKiri.rotation.x = b.lenganKanan.rotation.x = 0;
  FORENSIK.hasil = { cocok, sidik };
  gambarLayarMarkas({ cocok, baris: [`Paket ${bk.nomor} · segel ${bk.nomorSegel}`, `LAPSIT : ${bk.sidik.slice(0, 30)}…`, `Citra  : ${sidik.slice(0, 30)}…`, cocok ? "INTEGRITY VALID · LAPSIT terverifikasi" : "INTEGRITY INVALID · bukti ditolak", "Write-blocker: RO=1 sepanjang akuisisi"] });
  rantai("Kasi Siber Satuan Atas", cocok ? `sidik jari citra = LAPSIT; LAPSIT ${bk.nomor} disahkan` : "sidik jari BERBEDA; bukti ditolak", { tahap: "Verifikasi forensik", dari: "Analis Forensik", ke: "Kasi Siber", cam: "CAM-10" });
  if (cocok && !S.berkas.diverifikasi) { S.berkas.diverifikasi = true; S.berkas.lapsitTerverifikasi = true; S.poin = (S.poin || 0) + 20; catatPoin(); kilatPoin(); }
  suara[cocok ? "terima" : "tolak"]();
  comms("Kasi Siber", cocok ? `LAPSIT ${bk.nomor} terverifikasi Satuan Atas: sidik jari cocok, segel utuh. Melapor ke Dansat.` : `Sidik jari paket ${bk.nomor} BERBEDA. Bukti ditolak, insiden baru dibuka.`);
  catat(`Satuan Atas: verifikasi forensik paket ${bk.nomor} ${cocok ? "VALID, LAPSIT terverifikasi" : "INVALID, bukti ditolak"}.`);
  perbaruiTugas(); gambarStatus();
}
function aturUlangForensik() {
  FORENSIK.sesi++; FORENSIK.jalan = false; FORENSIK.hasil = null; FORENSIK.baris = [];
  const n = FORENSIK.npc; if (!n) return;
  for (const j of PEJALAN) if (j.t === n) PEJALAN.delete(j);
  const b = n.userData.bagian; n.position.set(42.6, 0, 6.0); n.rotation.y = -Math.PI / 2; n.userData.peran = "diam";
  for (const k of ["kakiKiri", "kakiKanan", "lenganKiri", "lenganKanan"]) b[k].rotation.x = 0;
  scene.add(FORENSIK.usb); FORENSIK.usb.visible = false; FORENSIK.kabel.forEach((k) => { k.visible = false; }); ledWB(false, false);
  $("#forensik-dok").hidden = true; $("#fd-terminal").textContent = ""; layarForensik();
}

// Mode praktik: pemain sendiri memasang pemblokir tulis dan mengetik perintahnya.
const PRAKTIK = { baris: [], bk: null, wb: false, usb: false, langkah: 2, ubah: false, latihan: false };
async function paketPraktik() {
  if (S.berkas.bukti?.blob) return { bk: S.berkas.bukti, latihan: false };
  const teks = `PAKET LATIHAN SATUAN ATAS (bukan dari posko)\nMANIFEST contoh\nDibuat ${new Date().toISOString()}\n`;
  const blob = new Blob([teks], { type: "text/plain" }), sidik = await sha256Hex(await blob.arrayBuffer());
  return { bk: { nomor: "BB-LATIHAN", nomorSegel: `SG-LAT-${sidik.slice(0, 4).toUpperCase()}`, sidik, blob }, latihan: true };
}
async function bukaPraktik() {
  const { bk, latihan } = await paketPraktik();
  Object.assign(PRAKTIK, { bk, latihan, wb: false, usb: false, langkah: 2, ubah: false });
  $("#forensik-praktik").hidden = false; DUNIA.jeda = true; PRAKTIK.baris = ["# Terminal forensik Satuan Atas. Ketik bantuan untuk panduan."]; warnaiTerminal($("#fp-terminal"), PRAKTIK.baris);
  $("#fp-paket").textContent = latihan ? `Paket latihan ${bk.nomor} (belum ada paket dari posko). Segel ${bk.nomorSegel}.` : `Paket ${bk.nomor} dari posko · segel ${bk.nomorSegel} · sidik LAPSIT ${bk.sidik.slice(0, 16)}…`;
  $("#fp-mengapa").textContent = "Posko tidak memegang kunci privat: amplop bukti hanya bisa dibuka Satuan Atas. Media bukti tidak boleh dicolok langsung, karena sistem operasi bisa menulis metadata dan mengubah bukti. Pemblokir tulis menjamin baca saja.";
  gambarPraktik();
}
function tutupPraktik() { $("#forensik-praktik").hidden = true; DUNIA.jeda = false; document.activeElement?.blur(); }
function gambarPraktik() {
  $("#fp-status").replaceChildren(...[["Pemblokir tulis ke laptop", PRAKTIK.wb], ["Media bukti di pemblokir (RO)", PRAKTIK.usb], ["Uji manipulasi 1 bit", PRAKTIK.ubah ? "AKTIF" : false]]
    .map(([t, v]) => el("li", v ? "ok" : "", `${v ? "✓" : "○"} ${t}${typeof v === "string" ? `: ${v}` : ""}`)));
  $("#fp-langkah").replaceChildren(...LANGKAH_FORENSIK.slice(2).map((l, j) => { const li = el("li", j + 2 < PRAKTIK.langkah ? "selesai" : j + 2 === PRAKTIK.langkah ? "kini" : ""); li.append(el("span", null, `${l.judul}: `), el("code", null, cmdForensik(j + 2, PRAKTIK.bk))); return li; }));
}
function cetakPraktik(...baris) { PRAKTIK.baris.push(...baris); warnaiTerminal($("#fp-terminal"), PRAKTIK.baris); }
function aksiPraktik(a) {
  const P = PRAKTIK;
  if (a === "segel") {
    const rek = (S.riwayat || []).filter((r) => r.cam), cams = [...new Set(rek.map((r) => r.cam))];
    cetakPraktik(`[meja] Segel ${P.bk.nomorSegel}: ${P.bk.segelRusak ? "RUSAK" : "UTUH"}.`, P.latihan ? "[meja] Paket latihan: belum ada rekaman rantai bukti." : `[meja] Rekaman CCTV rantai bukti: ${rek.length} segmen dari ${cams.join(", ") || "-"}.`);
  } else if (a === "langsung") {
    cetakPraktik("[DITOLAK] Media bukti tidak boleh dicolok langsung ke laptop: sistem operasi bisa me-mount dan menulis metadata, sehingga sidik jarinya berubah.");
    suara.tolak();
  } else if (a === "wb") { P.wb = true; cetakPraktik("[meja] Pemblokir tulis terhubung ke laptop · LED DAYA menyala."); suara.bip(); }
  else if (a === "usb") {
    if (!P.wb) { cetakPraktik("[DITOLAK] Hubungkan pemblokir tulis ke laptop dulu. Media bukti hanya boleh masuk lewat pemblokir tulis."); suara.tolak(); }
    else { P.usb = true; cetakPraktik("[meja] Media bukti terpasang di pemblokir tulis · LED RO menyala (baca saja)."); suara.segel(); }
  } else if (a === "ubah") { P.ubah = !P.ubah; P.langkah = Math.min(P.langkah, 3); cetakPraktik(P.ubah ? "[uji] Satu bit pada salinan media dibalik. Ulangi dcfldd dan perhatikan hasilnya." : "[uji] Manipulasi dimatikan; media kembali seperti diterima."); }
  gambarPraktik();
}
async function sidikPraktik() {
  const buf = new Uint8Array(await PRAKTIK.bk.blob.arrayBuffer());
  if (PRAKTIK.ubah) { const c = buf.slice(); c[Math.floor(c.length / 2)] ^= 1; return sha256Hex(c.buffer); }
  return sha256Hex(buf.buffer);
}
async function perintahPraktik(baris) {
  const P = PRAKTIK, c = baris.trim().replace(/\s+/g, " ");
  cetakPraktik(`kasisiber@markas:~$ ${c}`);
  if (!c) return;
  if (c === "bantuan") { cetakPraktik("Urutan: pasang pemblokir tulis, masukkan media, lalu ketik perintah di panduan kiri satu per satu.", "bersihkan: kosongkan layar."); return; }
  if (c === "bersihkan") { PRAKTIK.baris = []; warnaiTerminal($("#fp-terminal"), []); return; }
  const i = [2, 3, 4, 5].find((j) => c === cmdForensik(j, P.bk));
  if (i === undefined) { cetakPraktik("Perintah tidak dikenal di latihan ini. Salin perintah dari panduan (klik untuk mengisi)."); return; }
  if (!P.usb) { cetakPraktik("lsblk: media bukti belum terpasang lewat pemblokir tulis."); suara.tolak(); return; }
  if (i > P.langkah) { cetakPraktik(`Jalankan dulu langkah: ${cmdForensik(P.langkah, P.bk)}`); return; }
  P.sidik = i >= 3 ? (i === 3 || !P.sidik ? await sidikPraktik() : P.sidik) : P.sidik;
  cetakPraktik(...keluaranForensik(i, P.bk, P.sidik || P.bk.sidik));
  suara[(i === 4 || i === 5) && P.sidik !== P.bk.sidik ? "tolak" : "bip"]();
  P.langkah = Math.max(P.langkah, i + 1); gambarPraktik();
  if (i === 5) cetakPraktik(P.sidik === P.bk.sidik ? "# Latihan selesai. Status resmi paket tetap ditentukan verifikasi di meja ini, bukan oleh latihan." : "# Manipulasi 1 bit terdeteksi: satu bit saja mengubah seluruh sidik jari SHA-256.");
}
function pasangForensik() {
  $("#fd-tutup").addEventListener("click", () => { $("#forensik-dok").hidden = true; });
  $("#fp-tutup").addEventListener("click", tutupPraktik);
  for (const b of document.querySelectorAll("#fp-aksi button")) b.addEventListener("click", () => aksiPraktik(b.dataset.a));
  $("#fp-form").addEventListener("submit", async (e) => { e.preventDefault(); const i = $("#fp-masukan"); const v = i.value; i.value = ""; await perintahPraktik(v); });
  $("#fp-langkah").addEventListener("click", (e) => { const c = e.target.closest("code"); if (c) { $("#fp-masukan").value = c.textContent; $("#fp-masukan").focus(); } });
  $("#cctv-tutup").addEventListener("click", tutupCCTV);
  $("#tab-riwayat").addEventListener("click", () => pilihTabLayar("riwayat"));
  $("#unduh-riwayat").addEventListener("click", unduhRiwayat);
}

// ------------------------------------------------------------------ Mode Demo Otomatis: agen FSM, kendali pengamat (peragaan)
const DEMO = { aktif: false, jeda: false, k: 1, sutradara: true, preset: "sop", sesi: 0, fokus: null, paksa: null, tJeda: 0, tAgen: 0, tTutup: 0, selesai: false };
const PRESET_DEMO = { sop: "Alur optimal (SOP sesuai doktrin)", genset: "Dampak genset: kesalahan lalu pemulihan" };
/** Jeda yang menghormati tombol Jeda dan kecepatan demo. */
function tunda(ms) {
  return new Promise((ok) => {
    let sisa = ms;
    const tik = () => { if (!DEMO.jeda) sisa -= 100 * CEPAT_UJI; if (sisa <= 0) ok(); else setTimeout(tik, 100); };
    setTimeout(tik, Math.min(100, ms / CEPAT_UJI));
  });
}
/** Indikator keputusan agen di atas lencana peran. */
function statusAgen(t, teks) {
  if (!t) return;
  let s = t.userData.agen;
  if (!teks) { if (s) s.visible = false; return; }
  if (s && s.userData.teks === teks) { s.visible = true; return; }
  if (s) { t.remove(s); s.material.map.dispose(); }
  const c = document.createElement("canvas"), k = c.getContext("2d"), huruf = "700 30px ui-monospace, monospace", isi = `AGEN · ${teks}`;
  k.font = huruf; const w = Math.ceil(k.measureText(isi).width) + 36; c.width = w; c.height = 48;
  k.font = huruf; k.fillStyle = "rgba(30,22,4,.92)"; k.beginPath(); k.roundRect(2, 2, w - 4, 44, 10); k.fill();
  k.strokeStyle = "#f2c14e"; k.lineWidth = 3; k.stroke(); k.fillStyle = "#ffd76a"; k.textBaseline = "middle"; k.fillText(isi, 18, 26);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false }));
  s.scale.set(0.17 * (w / 48), 0.17, 1); s.position.y = t === truk ? 3.4 : 2.66; s.renderOrder = 6; s.userData.teks = teks; t.add(s); t.userData.agen = s;
}
const LANGKAH_AGEN_FORENSIK = ["Ambil media bukti", "Pasang write-blocker", "Cek proteksi tulis (RO=1)", "Akuisisi citra forensik", "Cocokkan hash dengan LAPSIT", "Sahkan hasil verifikasi"];
/** FSM tiap agen: status diturunkan dari keadaan dunia, kamera sutradara mengikuti agen yang aktif. */
function perbaruiAgen(sekarang) {
  if (!DEMO.aktif || sekarang - DEMO.tAgen < 300) return; DEMO.tAgen = sekarang;
  let fokus = null;
  for (const a of Object.values(TIM)) { statusAgen(a.tokoh, a.tugas ? a.tugas.teks : null); if (a.jalur && !fokus) fokus = a.tokoh; }
  const kt = KURIR.tahap;
  statusAgen(kurirNPC, kt === "ke-dansat" ? "Lapor Dansat: periksa segel" : kt === "diperiksa" ? "Segel diperiksa Dansat" : kt === "tunggu-lapsit" ? "Tunggu LAPSIT bertanda tangan" : kt === "ke-truk" ? "Menuju kendaraan" : /kasi-siber/.test(kt || "") ? "Serahkan LAPSIT & koper ke Kasi Siber" : null);
  statusAgen(truk, KONVOI.aktif ? (KONVOI.berhenti ? "Pemeriksaan di Pos Jaga" : "Kawal bukti ke Satuan Atas") : null);
  for (const n of NPC) if (n.userData.penjaga) statusAgen(n, KONVOI.berhenti ? "Verifikasi segel di Pos Jaga" : null);
  statusAgen(dansatNPC, kt === "diperiksa" ? "Periksa segel & paraf" : S.berkas.lapsitTerverifikasi ? "LAPSIT disahkan" : null);
  statusAgen(FORENSIK.npc, FORENSIK.jalan && !FORENSIK.hasil ? LANGKAH_AGEN_FORENSIK[Math.min(FORENSIK.i || 0, 5)] : null);
  statusAgen(kasiSiberNPC, FORENSIK.hasil ? (FORENSIK.hasil.cocok ? "Sahkan LAPSIT: VALID" : "Tolak bukti: INVALID") : S.berkas.diMarkas ? "Awasi akuisisi forensik" : null);
  if (FORENSIK.jalan && !FORENSIK.hasil) fokus = FORENSIK.npc;
  else if (kt) fokus = kurirNPC;
  else if (KONVOI.aktif) fokus = truk;
  DEMO.fokus = DEMO.paksa || DEMO.sorot || fokus || pemain;
}
function langkahDemo(teks) { $("#demo-langkah").textContent = teks; catat(`Demo: ${teks}.`); }
async function tungguDialog() { while (!$("#dialog").hidden) await tunda(200); }
async function tungguSampai(cek, batas = 600000) { const t0 = performance.now(); while (!cek() && performance.now() - t0 < batas) await tunda(300); }
async function jalanOperator(id, teks) {
  const sesi = DEMO.sesi, b = BENDA[id];
  langkahDemo(teks); statusAgen(pemain, teks); DEMO.paksa = pemain;
  const jalur = hitungJalur(pemain.position, b.pos).slice(1);
  if (jalur.length) await jalanNPC(pemain, jalur, 4.2);
  return sesi === DEMO.sesi;
}
async function isolasiAgen() {
  const t = await loket("POST", "/api/tahan", { layanan_id: LAYANAN, tujuan: "isolasi" });
  $("#bilah-tahan").hidden = false;
  for (let i = 1; i <= 8; i++) { $("#bilah-isi").style.width = `${i * 12.5}%`; suara.tahan(i / 8); await tunda(TAHAN_MS / 8); }
  batalTahan();
  await AKSI.pusatOT({ token: t.data?.token, lama: TAHAN_MS });
}
async function skripDemo(sesi) {
  const hidup = () => sesi === DEMO.sesi;
  if (!(await jalanOperator("konsol", "Pantau alarm di konsol"))) return;
  await tunda(700); await mulaiKasus(["ot"]); await tungguDialog(); if (!hidup()) return;
  if (DEMO.preset === "genset") {
    if (!(await jalanOperator("ujiGenset", "KESALAHAN: matikan genset"))) return;
    padamkanDaya(); langkahDemo("Dampak: RS Kesdam padam, UPS menipis (lihat CCTV)");
    if (DEMO.sutradara) { await tunda(1500); bukaCCTV(0); await tunda(4500); if (CCTV.zoom >= 0) tutupCCTV(); }
    await tunda(4000); await tungguDialog(); if (!hidup()) return;
    statusAgen(pemain, "Pemulihan: nyalakan genset"); langkahDemo("Pemulihan: genset dinyalakan kembali"); pulihkanDaya(); await tunda(1500);
  }
  if (!(await jalanOperator("pusat", "Isolasi anomali: bukti dulu, baru putus"))) return;
  await isolasiAgen(); await tungguDialog(); if (!hidup()) return;
  langkahDemo("Tim lapangan bekerja serentak; Operator memantau dari posko"); statusAgen(pemain, "Pantau tim dari posko");
  DEMO.paksa = null; DUDUK.otomasi = true;
  await tungguSampai(() => !hidup() || tahapKini("ot") >= 3); if (!hidup()) return;
  if (!(await jalanOperator("pusat", "Pulihkan jalur OT (sidik jari dicek ulang)"))) return;
  await AKSI.pusatOT({}); await tungguDialog(); if (!hidup()) return;
  if (!(await jalanOperator("papan", "Evaluasi dan tutup insiden"))) return;
  await AKSI.papanOT(); await tungguDialog(); if (!hidup()) return;
  statusAgen(pemain, null); DEMO.paksa = null;
  langkahDemo("Ikuti bukti: kurir → Pos Jaga → Kasi Siber → Analis Forensik");
  await tungguSampai(() => !hidup() || !!FORENSIK.hasil || !!KONVOI.ditahan); if (!hidup()) return;
  DEMO.paksa = kasiSiberNPC; langkahDemo(FORENSIK.hasil?.cocok ? "LAPSIT disahkan Kasi Siber Satuan Atas: VALID" : "Bukti ditolak Satuan Atas");
  await tunda(4000); if (!hidup()) return;
  DEMO.selesai = true; DEMO.paksa = null; $("#demo-jeda").textContent = "↻ Ulangi";
  langkahDemo("Demo selesai. Tekan Ulangi, atau Ambil alih untuk mencoba sendiri.");
}
async function mulaiDemo(preset = DEMO.preset, aturUlangDulu = false) {
  const sesi = ++DEMO.sesi;
  Object.assign(DEMO, { aktif: true, jeda: false, preset, selesai: false, paksa: null });
  if (!S.tim) { S.tim = true; if (!Object.keys(TIM).length) bangunTim(); $("#hud-tim").hidden = false; }
  if (fps.aktif) alihKamera(); if (KOMANDO.aktif) alihKomando();
  CEPAT_UJI = BASIS_CEPAT * DEMO.k;
  document.body.classList.add("mode-demo"); $("#demo-hud").hidden = false;
  $("#demo-preset").textContent = PRESET_DEMO[preset]; $("#demo-jeda").textContent = "⏸ Jeda"; $("#tombol-demo").textContent = "■ Manual";
  if (!$("#dialog").hidden) { clearTimeout(DEMO.tTutup); DEMO.tTutup = setTimeout(() => !$("#dialog").hidden && tutupDialog(), 3500); }
  if (aturUlangDulu) { await tungguDialog(); await aturUlang(); }
  await tungguDialog();
  if (sesi !== DEMO.sesi) return;
  skripDemo(sesi);
}
function ambilAlih() {
  DEMO.sesi++; for (const j of PEJALAN) if (j.t === pemain) PEJALAN.delete(j);
  Object.assign(DEMO, { aktif: false, jeda: false, paksa: null, fokus: null });
  CEPAT_UJI = BASIS_CEPAT; DUDUK.otomasi = false; clearTimeout(DEMO.tTutup);
  for (const t of [pemain, truk, kurirNPC, dansatNPC, kasiSiberNPC, FORENSIK.npc, ...NPC, ...Object.values(TIM).map((a) => a.tokoh)]) statusAgen(t, null);
  document.body.classList.remove("mode-demo"); $("#demo-hud").hidden = true; $("#tombol-demo").textContent = "▶ Demo";
  catat("Ambil alih: kendali kembali ke Anda (Mode Manual). Tugas tim yang sedang berjalan tetap diselesaikan.");
}
function alihJedaDemo() {
  if (DEMO.selesai) { mulaiDemo(DEMO.preset, true); return; }
  DEMO.jeda = !DEMO.jeda;
  if (DEMO.jeda) DEMO.tJeda = performance.now(); else if (KONVOI.aktif && !KONVOI.berhenti) KONVOI.t0 += performance.now() - DEMO.tJeda;
  $("#demo-jeda").textContent = DEMO.jeda ? "▶ Lanjut" : "⏸ Jeda";
}
function pasangVolume() {
  const panel = $("#panel-volume"), tombol = $("#tombol-volume");
  for (const r of panel.querySelectorAll("input[data-bus]")) {
    r.value = Math.round((suara.level[r.dataset.bus] ?? 0.8) * 100);
    r.addEventListener("input", () => suara.aturLevel(r.dataset.bus, Number(r.value) / 100));
  }
  tombol.addEventListener("click", () => { suara.hidupkan(); panel.hidden = !panel.hidden; tombol.setAttribute("aria-expanded", String(!panel.hidden)); tombol.blur(); });
}
function pasangDemo() {
  $("#demo-jeda").addEventListener("click", (e) => { alihJedaDemo(); e.currentTarget.blur(); });
  $("#demo-laju").addEventListener("click", (e) => { DEMO.k = DEMO.k === 1 ? 2 : 1; CEPAT_UJI = BASIS_CEPAT * DEMO.k; e.currentTarget.textContent = `${DEMO.k}×`; e.currentTarget.blur(); });
  $("#demo-sutradara").addEventListener("click", (e) => { DEMO.sutradara = !DEMO.sutradara; e.currentTarget.classList.toggle("aktif", DEMO.sutradara); e.currentTarget.setAttribute("aria-pressed", DEMO.sutradara); e.currentTarget.blur(); });
  $("#demo-ambil").addEventListener("click", (e) => { ambilAlih(); e.currentTarget.blur(); });
  $("#tombol-demo").addEventListener("click", (e) => {
    e.currentTarget.blur();
    if (DEMO.aktif) { ambilAlih(); return; }
    jelaskan({ tempat: "Mode Demo Otomatis", judul: "Pilih skenario demo",
      isi: ["Semua tokoh bekerja sendiri sebagai agen. Latihan diatur ulang dulu.", "Ambil alih kapan saja dengan tombol Ambil alih."],
      pilihan: Object.entries(PRESET_DEMO).map(([id, teks]) => ({ teks, aksi: () => mulaiDemo(id, true) })) });
  });
}

// ------------------------------------------------------------------ Animasi diegetik: brankas, printer, Dansat
// Berbasis waktu lewat tunda(): ikut kecepatan Demo, berhenti saat Jeda, tidak bergantung fps.
let PRINTER = null, BRANKAS = null;
const MEJA_DANSAT = { lapsit: null, ba: null, lembar: null, pena: null, sibuk: false };
let mapKurir = null, mapMeja = null, lapsitMarkas = null;
function mapLapsitKurir() {
  if (!mapKurir) { mapKurir = barangLapsit.clone(); mapKurir.position.set(-0.06, -0.62, 0.12); kurirNPC.userData.bagian.lenganKiri.add(mapKurir); }
  return mapKurir;
}
function mapMejaDansat() {
  if (!mapMeja) { mapMeja = barangLapsit.clone(); mapMeja.rotation.set(0, Math.PI / 2, Math.PI / 2); mapMeja.position.set(-12.05, 0.862, 9.5); scene.add(mapMeja); }
  return mapMeja;
}
function kertasMarkas() {
  if (!lapsitMarkas) { lapsitMarkas = kertasMeja("lapsit"); lapsitMarkas.m.position.set(39.25, 0.846, 9.9); }
  return lapsitMarkas;
}
let LAMBAT_ANIM = 1;                          // pengali durasi animasi (uji otomatis memperlambat untuk tangkapan layar)
const tundaA = (ms) => tunda(ms * LAMBAT_ANIM);
/** Tween berbasis waktu nyata (bukan jumlah bingkai): selesai tepat waktu di laptop cepat maupun lambat. */
async function tween(ms, fn) {
  const mulus = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
  let t = 0;
  while (t < ms) {
    const a = performance.now(); await tundaA(30);
    t += Math.min(1200, performance.now() - a) * CEPAT_UJI / LAMBAT_ANIM;      // jeda panjang (tombol Jeda) dibatasi agar tidak melompat
    fn(mulus(Math.min(1, t / ms)));
  }
}
function hadapkan(t, x, z) { t.rotation.y = Math.atan2(x - t.position.x, z - t.position.z); }
/** Kamera Sutradara (Mode Demo) menyorot pelaku animasi dan sedikit mendekat. */
// Antrean sorotan: animasi pertama memegang kamera sampai selesai, lalu diserahkan ke animasi berikutnya yang masih berjalan.
const SOROTAN = [];
function sorotKamera(o, yaw = null, jarak = 5.4) { const h = { o, yaw, jarak }; SOROTAN.push(h); terapkanSorot(); return h; }
function lepasSorot(h) { const i = SOROTAN.indexOf(h); if (i >= 0) SOROTAN.splice(i, 1); terapkanSorot(); }
function terapkanSorot() {
  const h = SOROTAN[0] || null;
  DEMO.sorot = h ? h.o : null;
  if (h === DEMO.sorotKini) return;
  DEMO.sorotKini = h;
  if (!(DEMO.aktif && DEMO.sutradara)) return;
  if (h) {
    if (DEMO.jarakAsal == null) DEMO.jarakAsal = { jarak: kam.jarakT, yaw: kam.yawT, pitch: kam.pitchT };
    kam.jarakT = h.jarak; kam.pitchT = 0.5;
    if (h.yaw != null) kam.yawT += Math.atan2(Math.sin(h.yaw - kam.yawT), Math.cos(h.yaw - kam.yawT));   // putar lewat jalur terpendek
  } else if (DEMO.jarakAsal != null) { kam.jarakT = DEMO.jarakAsal.jarak; kam.yawT = DEMO.jarakAsal.yaw; kam.pitchT = DEMO.jarakAsal.pitch; DEMO.jarakAsal = null; }
}
/** Barang di tangan tokoh selain Operator: salinan bentuk barang yang dibawa Operator. */
function pegang(t, jenis, ya) {
  if (!t || t === pemain) return;
  const u = t.userData; u.pegang = u.pegang || {};
  if (!u.pegang[jenis]) { const c = (jenis === "bukti" ? barangBukti : barangLapsit).clone(); c.visible = false; u.bagian.lenganKanan.add(c); u.pegang[jenis] = c; }
  u.pegang[jenis].visible = ya;
}
/** Selama animasi, gerak bawaan (ayunan lengan, menoleh) tidak menimpa pose. */
function mulaiPose(t) { t.userData.anim = true; if (t === pemain) { const j = DUNIA.jeda; DUNIA.jeda = true; return () => { DUNIA.jeda = j; t.userData.anim = false; }; } return () => { t.userData.anim = false; }; }

async function animasiBrankas(pelaku) {
  if (!BRANKAS || BRANKAS.userData.sibuk) return;
  const B = BRANKAS.userData, b = pelaku.userData.bagian, pos = BRANKAS.position, selesaiPose = mulaiPose(pelaku);
  B.sibuk = true; const sh = sorotKamera(pelaku, -Math.PI / 4 + BRANKAS.rotation.y);   // tiga perempat depan-kiri, kamera tetap di dalam ruang
  const depan = new THREE.Vector3(0, 0, 1.25).applyQuaternion(BRANKAS.quaternion).add(pos);              // berdiri tepat di depan pintu
  if (Math.hypot(pelaku.position.x - depan.x, pelaku.position.z - depan.z) > 0.4) await jalanNPC(pelaku, [[depan.x, depan.z]], 2.4);
  hadapkan(pelaku, pos.x, pos.z);
  B.led.material.emissive.setHex(0xf2c14e); b.lenganKanan.rotation.x = -1.15;
  suara.brankas?.("kunci", pos);
  await tween(700, (p) => { B.roda.rotation.z = p * Math.PI * 3; });                     // putar roda kombinasi
  await tween(250, (p) => { B.gagang.rotation.z = -p * 0.6; });                          // tuas turun
  B.led.material.emissive.setHex(0x3ee08f); suara.brankas?.("buka", pos);
  await tween(800, (p) => { B.pintu.rotation.y = -p * 1.9; B.lampuDalam.material.emissiveIntensity = 0.15 + p * 2; });
  b.tubuh.rotation.x = 0.18; b.lenganKanan.rotation.x = -1.45; await tundaA(450);           // meraih ke rak
  B.isi.visible = false; if (pelaku === pemain) barangBukti.visible = true; else pegang(pelaku, "bukti", true);
  suara.serah(); b.lenganKanan.rotation.x = -0.6; b.tubuh.rotation.x = 0; await tundaA(300);
  suara.brankas?.("tutup", pos);
  await tween(600, (p) => { B.pintu.rotation.y = -(1 - p) * 1.9; B.lampuDalam.material.emissiveIntensity = 2.15 - p * 2; });
  B.gagang.rotation.z = 0; B.roda.rotation.z = 0; B.led.material.emissive.setHex(0xff3344); b.lenganKanan.rotation.x = 0;
  B.sibuk = false; selesaiPose(); lepasSorot(sh);
}
async function animasiPrinter(pelaku) {
  if (!PRINTER) return;
  const P = PRINTER.userData, b = pelaku.userData.bagian, pos = PRINTER.position, selesaiPose = mulaiPose(pelaku);
  const sh = sorotKamera(pelaku, -2.4);                                                     // dari belakang printer: wajah pelaku dan kertas keluar
  const depan = new THREE.Vector3(0, 0, -1.0).applyQuaternion(PRINTER.quaternion).add(pos);              // sisi baki keluar
  if (Math.hypot(pelaku.position.x - depan.x, pelaku.position.z - depan.z) > 0.4) await jalanNPC(pelaku, [[depan.x, depan.z]], 2.4);
  hadapkan(pelaku, pos.x, pos.z);
  P.led.material.emissive.setHex(0x38bdf8); suara.cetak({ x: pos.x, z: pos.z });
  P.kertas.visible = true;
  await tween(1600, (p) => { P.kertas.position.z = -0.1 - p * 0.38; P.kertas.position.y = p < 0.7 ? 0.75 : 0.75 - ((p - 0.7) / 0.3) * 0.065; });
  b.lenganKanan.rotation.x = -1.2; await tundaA(450);                                       // ambil dari baki
  P.kertas.visible = false; if (pelaku === pemain) barangLapsit.visible = true; else pegang(pelaku, "lapsit", true);
  suara.kertas?.(pos); b.lenganKanan.rotation.x = -0.3; await tundaA(250);
  b.lenganKanan.rotation.x = 0; P.led.material.emissive.setHex(0x2aa874); P.kertas.position.set(0, 0.75, -0.1);
  selesaiPose(); lepasSorot(sh);
}

// Meja Dansat: dua dokumen (LAPSIT tetap di meja setelah disahkan; berita acara kurir dikembalikan) dan pena.
const TITIK_TTD = Array.from({ length: 64 }, (_, i) => [166 + i * 2, 366 + Math.sin(i * 0.55) * 14 * (1 - i / 90) + Math.cos(i * 0.21) * 7]);
function kertasMeja(jenis) {
  const c = document.createElement("canvas"); c.width = 320; c.height = 420;
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.42), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.85 }));
  m.rotation.set(-Math.PI / 2, 0, Math.PI); m.visible = false; scene.add(m);
  const d = { c, k: c.getContext("2d"), tx, m, jenis }; gambarKertas(d); return d;
}
function gambarKertas(d, { ttd = 0, stempel = false, segel = "" } = {}) {
  const k = d.k, lapsit = d.jenis === "lapsit";
  k.fillStyle = "#f8fafc"; k.fillRect(0, 0, 320, 420);
  k.fillStyle = lapsit ? "#1e293b" : "#7c2d12"; k.fillRect(18, 18, 284, 32);
  k.fillStyle = "#f1f5f9"; k.font = "800 17px system-ui, sans-serif"; k.fillText(lapsit ? "LAPSIT · NUSANTARA SHIELD" : "BERITA ACARA SERAH TERIMA", 28, 40);
  k.fillStyle = "#64748b"; for (let y = 72; y < 270; y += 16) k.fillRect(24, y, 190 + ((y * 37) % 80), 6);
  if (segel) { k.fillStyle = "#b91c1c"; k.font = "700 17px ui-monospace, monospace"; k.fillText(`SEGEL ${segel}`, 24, 296); }
  k.strokeStyle = "#94a3b8"; k.lineWidth = 2; k.strokeRect(150, 312, 150, 90);
  k.fillStyle = "#475569"; k.font = "700 12px system-ui, sans-serif"; k.fillText(lapsit ? "MENGETAHUI · DANSAT" : "PARAF DANSAT", 158, 328);
  const n = Math.floor(ttd * TITIK_TTD.length);
  if (n > 1) { k.strokeStyle = "#1d4ed8"; k.lineWidth = 3; k.lineJoin = "round"; k.beginPath(); TITIK_TTD.slice(0, n).forEach(([x, y], i) => (i ? k.lineTo(x, y) : k.moveTo(x, y))); k.stroke(); }
  if (stempel) { k.save(); k.translate(92, 356); k.rotate(-0.22); k.strokeStyle = "#dc2626"; k.lineWidth = 4; k.strokeRect(-62, -22, 124, 44); k.fillStyle = "#dc2626"; k.font = "900 20px system-ui, sans-serif"; k.textAlign = "center"; k.fillText("DIKETAHUI", 0, 8); k.restore(); }
  d.tx.needsUpdate = true;
}
function bangunMejaDansat() {
  MEJA_DANSAT.lapsit = kertasMeja("lapsit"); MEJA_DANSAT.lapsit.m.position.set(-12.05, 0.846, 9.84);
  MEJA_DANSAT.ba = kertasMeja("ba"); MEJA_DANSAT.ba.m.position.set(-11.45, 0.847, 9.78);
  const piv = new THREE.Group(); piv.position.set(-12.05, 0.849, 10.05); piv.visible = false; scene.add(piv);       // lembar yang dibalik (poros di tepi atas)
  const lb = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.42), MEJA_DANSAT.lapsit.m.material); lb.rotation.set(-Math.PI / 2, 0, Math.PI); lb.position.z = -0.21; piv.add(lb);
  MEJA_DANSAT.lembar = piv;
  MEJA_DANSAT.pena = pena(); MEJA_DANSAT.pena.position.set(0.06, -0.66, 0.1); MEJA_DANSAT.pena.rotation.x = 0.5; MEJA_DANSAT.pena.visible = false;
  dansatNPC.userData.bagian.lenganKanan.add(MEJA_DANSAT.pena);
}
async function dansatDuduk(ya) {
  const b = dansatNPC.userData.bagian;
  await tween(450, (p) => { const q = ya ? p : 1 - p; dansatNPC.position.set(-12, -0.32 * q, 10.9 - 0.32 * q); b.kakiKiri.rotation.x = b.kakiKanan.rotation.x = -1.45 * q; });
  suara.kursi?.({ x: -12, z: 10.6 });
}
async function dansatTandaTangan(d, opsi, stempel) {
  const b = dansatNPC.userData.bagian;
  MEJA_DANSAT.pena.visible = true; b.kepala.rotation.x = 0.42; b.tubuh.rotation.x = 0.16;
  let tTulis = 0;
  await tween(1500, (p) => { b.lenganKanan.rotation.x = -1.1 + Math.sin(p * 40) * 0.08; b.lenganKanan.rotation.z = Math.cos(p * 33) * 0.16; gambarKertas(d, { ...opsi, ttd: p }); if (p - tTulis > 0.18) { tTulis = p; suara.tulis?.({ x: -12, z: 9.8 }); } });
  b.lenganKanan.rotation.z = 0;
  if (stempel) { await tween(250, (p) => { b.lenganKanan.rotation.x = -1.1 - p * 0.5; }); await tween(160, (p) => { b.lenganKanan.rotation.x = -1.6 + p * 0.55; }); gambarKertas(d, { ...opsi, ttd: 1, stempel: true }); suara.stempel?.({ x: -12, z: 9.8 }); await tundaA(350); }
  MEJA_DANSAT.pena.visible = false; b.lenganKanan.rotation.x = 0; b.kepala.rotation.x = 0; b.tubuh.rotation.x = 0;
}
/** Penyerah (Operator atau Perwira Penghubung) menyerahkan LAPSIT; Dansat duduk, membaca, membalik halaman, menandatangani, mencap. */
async function animasiDansatLapsit(penyerah) {
  while (MEJA_DANSAT.sibuk) await tundaA(300);
  MEJA_DANSAT.sibuk = true; const selesaiPose = mulaiPose(penyerah), bP = penyerah.userData.bagian, bD = dansatNPC.userData.bagian;
  dansatNPC.userData.peran = "animasi"; const sh = sorotKamera(dansatNPC, Math.PI / 2);
  if (Math.hypot(penyerah.position.x + 12, penyerah.position.z - 8.4) > 0.5) await jalanNPC(penyerah, [[-12.3, 8.4]], 2.4);
  hadapkan(penyerah, -12.05, 9.84); bP.lenganKanan.rotation.x = -1.2; await tundaA(420);
  if (penyerah === pemain) barangLapsit.visible = false; else pegang(penyerah, "lapsit", false);
  const L = MEJA_DANSAT.lapsit; gambarKertas(L); L.m.visible = true; suara.kertas?.({ x: -12, z: 9.8 });
  bP.lenganKanan.rotation.x = 0;
  await dansatDuduk(true);
  bD.kepala.rotation.x = 0.45; bD.lenganKiri.rotation.x = -0.9; await tundaA(700);                   // membaca
  MEJA_DANSAT.lembar.visible = true; suara.kertas?.({ x: -12, z: 9.8 });
  await tween(450, (p) => { MEJA_DANSAT.lembar.rotation.x = p * 2.9; }); await tundaA(650);             // balik halaman
  await tween(450, (p) => { MEJA_DANSAT.lembar.rotation.x = (1 - p) * 2.9; }); MEJA_DANSAT.lembar.visible = false;
  await dansatTandaTangan(L, {}, true);
  bD.lenganKiri.rotation.x = 0; await dansatDuduk(false);
  dansatNPC.userData.peran = "diam"; MEJA_DANSAT.sibuk = false; selesaiPose(); lepasSorot(sh);
}
/** Kurir menaruh kantong bukti dan berita acara; Dansat mengangkat kantong, memeriksa segel sambil menoleh, memaraf, mengembalikan. */
async function animasiDansatKantong() {
  while (MEJA_DANSAT.sibuk) await tundaA(300);
  MEJA_DANSAT.sibuk = true; const bk = S.berkas.bukti, kot = kotakBuktiKurir, bK = kurirNPC.userData.bagian, bD = dansatNPC.userData.bagian, selesaiPose = mulaiPose(kurirNPC);
  const asal = { p: kot.position.clone(), r: kot.rotation.clone() };
  dansatNPC.userData.peran = "animasi"; const sh = sorotKamera(dansatNPC, Math.PI / 2);
  await jalanNPC(kurirNPC, [[-11.6, 8.4]], 2.4); hadapkan(kurirNPC, -11.6, 9.8);
  bK.lenganKanan.rotation.x = -1.2; await tundaA(400);
  scene.attach(kot); kot.position.set(-11.6, 0.96, 9.5); kot.rotation.set(0, 0, 0);
  const BA = MEJA_DANSAT.ba, opsi = { segel: bk?.nomorSegel || "" }; gambarKertas(BA, opsi); BA.m.visible = true; suara.kertas?.({ x: -11.6, z: 9.7 });
  bK.lenganKanan.rotation.x = 0;
  await dansatDuduk(true);
  bD.lenganKanan.add(kot); kot.position.set(0.05, -0.66, 0.16); kot.rotation.set(0, 0, 0); bD.lenganKanan.rotation.x = -1.35; bD.kepala.rotation.x = 0.2;
  await tween(1500, (p) => { bD.kepala.rotation.y = Math.sin(p * Math.PI * 2) * 0.4; kot.rotation.y = Math.sin(p * Math.PI * 2) * 0.6; });   // periksa segel dari dua sisi
  bD.kepala.rotation.y = 0; scene.attach(kot); kot.position.set(-11.6, 0.96, 9.5); kot.rotation.set(0, 0, 0); bD.lenganKanan.rotation.x = 0;
  await dansatTandaTangan(BA, opsi, false);
  if (S.berkas.dansat && MEJA_DANSAT.lapsit.m.visible) {                                            // LAPSIT asli dimasukkan map, disodorkan ke kurir
    bD.lenganKiri.rotation.x = -1.1; bD.kepala.rotation.x = 0.35; await tundaA(400);
    MEJA_DANSAT.lapsit.m.visible = false; const mp = mapMejaDansat(); mp.visible = true; suara.kertas?.({ x: -12, z: 9.6 });
    bD.lenganKiri.rotation.x = 0; bD.kepala.rotation.x = 0;
    comms("Dansat", "LAPSIT asli ikut kurir ke Kasi Siber. Salinannya saya arsipkan.");
    bK.lenganKiri.rotation.x = -1.2; await tundaA(500);
    mp.visible = false; mapLapsitKurir().visible = true; suara.serah(); bK.lenganKiri.rotation.x = 0;
  }
  await dansatDuduk(false);
  bK.lenganKanan.rotation.x = -1.2; await tundaA(350);
  bK.lenganKanan.add(kot); kot.position.copy(asal.p); kot.rotation.copy(asal.r); BA.m.visible = false; suara.serah();
  bK.lenganKanan.rotation.x = 0; dansatNPC.userData.peran = "diam"; MEJA_DANSAT.sibuk = false; selesaiPose(); lepasSorot(sh);
}
function aturUlangAnimasi() {
  if (PRINTER) { PRINTER.userData.kertas.visible = false; PRINTER.userData.kertas.position.set(0, 0.75, -0.1); }
  if (BRANKAS) { const B = BRANKAS.userData; B.pintu.rotation.y = 0; B.sibuk = false; B.led.material.emissive.setHex(0xff3344); B.lampuDalam.material.emissiveIntensity = 0.15; }
  for (const o of [mapKurir, mapMeja, lapsitMarkas?.m]) if (o) o.visible = false;
  if (MEJA_DANSAT.lapsit) { MEJA_DANSAT.lapsit.m.visible = false; MEJA_DANSAT.ba.m.visible = false; MEJA_DANSAT.lembar.visible = false; MEJA_DANSAT.pena.visible = false; MEJA_DANSAT.sibuk = false; }
  if (dansatNPC) { const b = dansatNPC.userData.bagian; dansatNPC.position.set(-12, 0, 10.9); dansatNPC.userData.peran = "diam"; for (const k of ["kakiKiri", "kakiKanan", "lenganKiri", "lenganKanan"]) b[k].rotation.set(0, 0, 0); b.kepala.rotation.set(0, 0, 0); b.tubuh.rotation.x = 0; }
  for (const a of Object.values(TIM)) { pegang(a.tokoh, "bukti", false); pegang(a.tokoh, "lapsit", false); a.tokoh.userData.anim = false; }
  if (kotakBuktiKurir && kurirNPC && kotakBuktiKurir.parent !== kurirNPC.userData.bagian.lenganKanan) { kurirNPC.userData.bagian.lenganKanan.add(kotakBuktiKurir); kotakBuktiKurir.position.set(0.05, -0.68, 0.14); kotakBuktiKurir.rotation.set(0, 0, 0); }
  SOROTAN.length = 0; terapkanSorot();
}

let fpsN = 0, fpsT = 0, DT = 1 / 60;
const adaDarurat = () => Object.keys(KASUS).some((k) => insiden(k) && !S.tamat[k]);
function putar(sekarang) {
  requestAnimationFrame(putar);
  fpsN++; if (sekarang - fpsT > 1000) { $("#fps").textContent = `${Math.round((fpsN * 1000) / (sekarang - fpsT))} fps`; fpsN = 0; fpsT = sekarang; }
  const dt = Math.min(0.05, (sekarang - waktuLalu) / 1000); waktuLalu = sekarang; DT = dt;
  if (!DUNIA.jeda) { gerak(dt, sekarang); cariDekat(); }
  loopTahan(sekarang);
  if (!DEMO.jeda) { gerakTim(dt); gerakKurir(dt); gerakPejalan(dt); }
  perbaruiAgen(sekarang); if (!DEMO.jeda) { gerakKonvoi(dt, sekarang); hidupkanAnalis(sekarang); } gambarJam(sekarang); loopDasbor(); gambarPenanda(); ayunPintuRak(dt, sekarang); aturKamera(dt); perbaruiKompas(); perbaruiLabel(dt); gambarJalur(sekarang); kedipLed(sekarang); animasiNPC(sekarang); suasanaInsiden(sekarang);
  layarGrafik.perbarui(sekarang, Object.keys(KASUS).some((k) => insiden(k) && !selesai(1, k)));
  if (layarTrafik) layarTrafik.perbarui(sekarang, !!insiden("ddos") && !selesai(1, "ddos"));
  if (!RS.blackout) kipas.rotation.z += dt * 14;                 // genset tetap menyala, kecuali uji kesalahan
  hidupkanRS(sekarang);
  cincin.scale.setScalar(1 + Math.sin(sekarang / 300) * 0.08);
  if (tandaKlik.visible) tandaKlik.scale.setScalar(1 + Math.sin(sekarang / 150) * 0.15);
  const atas = kamera.position.y > 2.7;
  if (PANEL_LAMPU[0] && PANEL_LAMPU[0].visible === atas) for (const pl of PANEL_LAMPU) pl.visible = !atas;
  perbaruiCCTV(sekarang);
  if (CCTV.zoom >= 0) { sembunyiUI(true); renderer.render(scene, CCTV.kam[CCTV.zoom]); sembunyiUI(false); }
  else renderer.render(scene, kamera);
}

// ------------------------------------------------------------------ Layar SOC (M): peristiwa dan terminal
function bukaLayar() { $("#layar-soc").hidden = false; DUNIA.jeda = true; gambarPeristiwa(); if (!$("#panel-terminal").hidden) $("#masukan-terminal").focus(); }
function tutupLayar() { $("#layar-soc").hidden = true; DUNIA.jeda = !$("#dialog").hidden; document.activeElement?.blur(); }
function pilihTabLayar(nama) {
  $("#panel-peristiwa").hidden = nama !== "peristiwa"; $("#panel-terminal").hidden = nama !== "terminal"; $("#panel-riwayat").hidden = nama !== "riwayat";
  $("#tab-peristiwa").classList.toggle("aktif", nama === "peristiwa"); $("#tab-terminal").classList.toggle("aktif", nama === "terminal"); $("#tab-riwayat").classList.toggle("aktif", nama === "riwayat");
  if (nama === "riwayat") gambarRiwayat();
  if (nama === "terminal") { if (!$("#keluaran-terminal").textContent) cetak("Terminal posko. Ketik bantuan untuk daftar perintah."); $("#masukan-terminal").focus(); }
}
function gabungPeristiwa() {
  for (const p of S.tele?.peristiwa || []) if (p.seq > S.seqLog) { S.log.unshift(p); S.seqLog = p.seq; }
  S.log = S.log.slice(0, 80);
}
function gambarPeristiwa() {
  if ($("#layar-soc").hidden) return;
  $("#daftar-peristiwa").replaceChildren(...S.log.slice(0, 40).map((p) => {
    const li = el("li", p.tingkat); li.append(el("span", "waktu", (p.waktu || "").slice(11, 19)), document.createTextNode(p.pesan)); return li;
  }));
}
function cetak(...baris) { const o = $("#keluaran-terminal"); o.textContent += `${baris.join("\n")}\n`; o.scrollTop = o.scrollHeight; }
const BANTUAN = [
  "bantuan                   daftar perintah",
  "status                    postur, insiden, dan langkah playbook",
  "verifikasi-audit          hitung ulang rantai HMAC log audit",
  "audit                     10 entri log audit terakhir",
  "bukti                     berita acara barang bukti",
  "ubah-log                  [latihan] sunting satu entri log, lalu jalankan verifikasi-audit",
  "ubah-bukti                [latihan] ubah satu bita bukti, lalu coba pulihkan",
  "ubah-paket                [latihan] ubah paket di tangan kurir; pos jaga dan markas akan menahannya",
  "bersihkan                 kosongkan layar",
];
async function jalankanPerintah(baris) {
  const [cmd] = baris.trim().split(/\s+/);
  cetak(`operator@posko:~$ ${baris}`);
  const tampil = (r, f) => cetak(r.ok ? f(r.data) : `DITOLAK ${r.status}: ${r.pesan}`);
  switch (cmd) {
    case "": return;
    case "bantuan": cetak(...BANTUAN, mandiri() ? "(Mode Mandiri: perintah dijawab mesin peragaan di peramban.)" : "(Mode Server: perintah memanggil loket server sungguhan.)"); return;
    case "bersihkan": $("#keluaran-terminal").textContent = ""; return;
    case "status": {
      const aktif = Object.keys(KASUS).filter((k) => insiden(k));
      cetak(`postur: ${(S.tele?.postur?.tingkat || "-").toUpperCase()}`, aktif.length ? "" : "insiden: tidak ada",
        ...aktif.flatMap((k) => { const ins = insiden(k); return [`insiden P${KASUS[k].prioritas} ${KASUS[k].singkat}: ${ins.judul}${k === S.fokus ? " (fokus)" : ""}`,
          ...ins.langkah.map((l, i) => `  ${ins.langkah_selesai[i] ? "[x]" : "[ ]"} ${i + 1}. ${l.split(":")[0]}`)]; }));
      return;
    }
    case "verifikasi-audit": tampil(await loket("GET", "/api/audit/verifikasi"), (d) => `${d.utuh ? "[UTUH]" : "[RUSAK]"} ${d.pesan} · ${d.jumlah} entri${d.hash_terakhir ? ` · sidik jari terakhir ${d.hash_terakhir.slice(0, 16)}…` : ""}`); return;
    case "audit": tampil(await loket("GET", "/api/audit"), (d) => (d.entri || []).slice(0, 10).map((e) => `#${String(e.urutan).padStart(3, "0")} ${e.waktu.slice(11, 19)} ${e.aktor.padEnd(9)} ${e.aksi}  ${e.hash.slice(0, 12)}…`).join("\n") || "(kosong)"); return;
    case "bukti": tampil(await loket("GET", "/api/bukti"), (d) => (d.entri || []).map((e) => `${e.nomor || e.detail?.nomor || "-"} ${e.sha256 || e.detail?.sha256 || ""}`).join("\n") || "(belum ada bukti)"); return;
    case "ubah-paket": {
      const bk = S.berkas.bukti;
      if (!bk) { cetak("Belum ada paket bukti di tangan siapa pun."); return; }
      const u = new Uint8Array(await bk.blob.arrayBuffer()); u[Math.min(60, u.length - 1)] ^= 1; bk.blob = new Blob([u]); bk.segelRusak = true;
      cetak(`Kantong ${bk.nomorSegel} dibuka dan satu bita paket ${bk.nomor} diubah. Pos jaga melihat segel fisiknya rusak; Markas akan mendapati sidik jarinya berbeda.`);
      return;
    }
    case "ubah-log":
    case "ubah-bukti": {
      if (!mandiri()) {
        const id = cmd === "ubah-log" ? "log_diubah" : "bukti_diubah";
        cetak("Mode Server tidak mengizinkan menyunting posko sungguhan. Percobaan yang sama dijalankan di lab sekali pakai (Coba Jalan Pintas):");
        tampil(await loket("POST", "/api/jalan-pintas", { percobaan: id }), (d) => `${d.judul}\n  tanpa sistem : ${d.tanpa.akibat}\n  dengan sistem: ${d.dengan.hasil} · ${d.dengan.alasan}`);
        return;
      }
      if (cmd === "ubah-log") { const n = S.mesin.ubahLog(); cetak(`Entri #${n} disunting diam-diam di memori peramban. Sekarang jalankan: verifikasi-audit`); }
      else { const b = S.mesin.ubahBukti(); cetak(b ? `Satu bita di ${b} diubah. ` + (Object.keys(KASUS).some((k) => insiden(k)) ? "Sekarang coba pulihkan di Pusat Keputusan atau tutup insiden: mesin akan menolak." : "Insiden sudah ditutup; pada latihan berikutnya, pulihkan akan ditolak bila bukti diubah seperti ini.") : "Belum ada bukti yang disegel."); }
      catat(`Latihan terminal: ${cmd}.`);
      return;
    }
    default: cetak(`Perintah tidak dikenal: ${cmd}. Ketik bantuan.`);
  }
}

function pasangKontrol() {
  $("#tombol-layar").addEventListener("click", () => ($("#layar-soc").hidden ? bukaLayar() : tutupLayar()));
  $("#tutup-layar").addEventListener("click", tutupLayar);
  $("#tab-peristiwa").addEventListener("click", () => pilihTabLayar("peristiwa"));
  $("#tab-terminal").addEventListener("click", () => pilihTabLayar("terminal"));
  $("#form-terminal").addEventListener("submit", async (e) => { e.preventDefault(); const i = $("#masukan-terminal"); const v = i.value; i.value = ""; suara.bip(); await jalankanPerintah(v); });
  $("#masukan-terminal").addEventListener("keydown", (e) => { if (e.key.length === 1 || e.key === "Backspace") suara.ketik(); });
  $("#tombol-suara").addEventListener("click", alihSuara);
  $("#verif-lanjut").addEventListener("click", lanjutVerif);
  $("#tombol-komando").addEventListener("click", (e) => { alihKomando(); e.currentTarget.blur(); });
  $("#ks-tutup").addEventListener("click", () => { $("#kartu-status").hidden = true; });
  pasangDasbor(); bangunPenanda(); pasangMisi(); pasangForensik(); pasangDemo(); pasangVolume();
  $("#tombol-terima").addEventListener("click", (e) => { terimaAlarm(); e.currentTarget.blur(); });
  const skala = (d) => { S.skala = Math.max(0.8, Math.min(1.5, (S.skala || 1) + d)); document.documentElement.style.setProperty("--skala", S.skala); };
  $("#tombol-kecil").addEventListener("click", (e) => { skala(-0.1); e.currentTarget.blur(); });
  $("#tombol-besar").addEventListener("click", (e) => { skala(0.1); e.currentTarget.blur(); });
  $("#verif-tutup").addEventListener("click", tutupVerif);
  $("#tombol-kamera").addEventListener("click", (e) => { alihKamera(); e.currentTarget.blur(); });
  $("#tombol-bantuan").addEventListener("click", bukaBantuan);
  addEventListener("keydown", (e) => {
    suara.hidupkan();
    if (e.target instanceof HTMLInputElement && e.target.type === "range") return;      // panah mengatur slider volume, bukan berjalan
    const k = e.key.toLowerCase();
    if (!$("#dialog").hidden) {
      if (S.pilihan && /^[1-9]$/.test(k) && S.pilihan[Number(k) - 1]) { e.preventDefault(); S.setelahTutup = S.pilihan[Number(k) - 1].aksi; tutupDialog(); return; }
      if (k === "escape" || (!S.pilihan && (k === "enter" || k === " "))) { e.preventDefault(); tutupDialog(); }
      return;
    }
    if (!$("#layar-soc").hidden) { if (k === "escape") { e.preventDefault(); tutupLayar(); } return; }
    if (!$("#panel-verif").hidden) { if (k === "enter") { e.preventDefault(); lanjutVerif(); } else if (k === "escape") { e.preventDefault(); tutupVerif(); } return; }
    if (!$("#dasbor-op").hidden) { if (k === "escape" || k === "e") { e.preventDefault(); berdiri(); } return; }
    if (!$("#siem").hidden) { if (k === "escape") { e.preventDefault(); tutupMisi(); } return; }
    if (!$("#forensik-praktik").hidden) { if (k === "escape") { e.preventDefault(); tutupPraktik(); } return; }
    if (CCTV.zoom >= 0) {
      e.preventDefault();
      if (k === "escape" || k === "c") tutupCCTV(); else if (k === "arrowright") bukaCCTV(CCTV.zoom + 1); else if (k === "arrowleft") bukaCCTV(CCTV.zoom - 1);
      else if (/^[0-9]$/.test(k)) bukaCCTV(k === "0" ? 9 : Number(k) - 1);
      return;
    }
    if (k === "j") { bukaMisi(); return; }
    if (k === "c" && $("#masuk").hidden) { bukaCCTV(0); return; }
    if (!$("#masuk").hidden) return;
    if (k === "m") { bukaLayar(); return; }
    if (k === "e") { if (!e.repeat) mulaiAksi(); e.preventDefault(); return; }
    if (k === "h") { document.body.classList.toggle("ringkas"); return; }
    if (k === "n") { alihSuara(); return; }
    if (k === "?" || k === "f1") { e.preventDefault(); bukaBantuan(); return; }
    if (S.tim && /^[1-9]$/.test(k)) { tugaskan(Number(k) - 1); return; }
    if (k === "tab") { e.preventDefault(); gilirFokus(); return; }
    if (k === "v") { if (KOMANDO.aktif) alihKomando(); alihKamera(); return; }
    if (k === "k") { alihKomando(); return; }
    if (k === "x") { terimaAlarm(); return; }
    if (k === "b") { infoBenda(); return; }
    if (k === "q") { kam.yawT += Math.PI / 4; return; }
    if (k === "r") { kam.yawT -= Math.PI / 4; return; }
    tombolDitekan.add(k);
  });
  addEventListener("keyup", (e) => { const k = e.key.toLowerCase(); tombolDitekan.delete(k); if (k === "e") lepasTahan(); });
  addEventListener("blur", () => { tombolDitekan.clear(); lepasTahan(); });
  // Seret (kiri atau kanan) memutar kamera; klik kiri tanpa seret menyuruh tokoh berjalan ke titik itu.
  let seret = null;
  const kanvas = renderer.domElement;
  kanvas.addEventListener("contextmenu", (e) => e.preventDefault());
  document.addEventListener("mousemove", (e) => {
    if (!fps.aktif || document.pointerLockElement !== kanvas || DUNIA.jeda) return;
    kam.yaw -= e.movementX * 0.0024; kam.yawT = kam.yaw;
    fps.pitch = Math.max(-1.2, Math.min(1.2, fps.pitch - e.movementY * 0.0024));
  });
  kanvas.addEventListener("pointerdown", (e) => {
    if (fps.aktif && e.button === 0 && !DUNIA.jeda) {
      suara.hidupkan();
      if (document.pointerLockElement !== kanvas) { kanvas.requestPointerLock?.(); return; }
      mulaiAksi(); return;                                    // FPS: klik kiri = berinteraksi (tahan untuk isolasi)
    }
  });
  kanvas.addEventListener("pointerup", (e) => { if (fps.aktif && e.button === 0) lepasTahan(); });
  kanvas.addEventListener("pointerdown", (e) => { if (fps.aktif && e.button === 0) return; suara.hidupkan(); seret = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, tombol: e.button }; kanvas.setPointerCapture(e.pointerId); });
  kanvas.addEventListener("pointermove", (e) => {
    if (!seret) return;
    kam.yawT -= (e.clientX - seret.x) * 0.006;
    if (fps.aktif) fps.pitch = Math.max(-1.2, Math.min(1.2, fps.pitch - (e.clientY - seret.y) * 0.004));
    else kam.pitchT = Math.max(0.15, Math.min(1.2, kam.pitchT + (e.clientY - seret.y) * 0.004));
    seret.x = e.clientX; seret.y = e.clientY;
  });
  kanvas.addEventListener("pointerup", (e) => {
    if (seret && seret.tombol === 0 && Math.hypot(e.clientX - seret.x0, e.clientY - seret.y0) < 5 && !DUNIA.jeda) (KOMANDO.aktif ? klikKomando : klikPindah)(e.clientX, e.clientY);
    seret = null;
  });
  kanvas.addEventListener("wheel", (e) => { kam.jarakT = Math.max(3.5, Math.min(15, kam.jarakT + Math.sign(e.deltaY) * 0.9)); e.preventDefault(); }, { passive: false });
  $("#dialog-tutup").addEventListener("click", tutupDialog);
  $("#tombol-ulang").addEventListener("click", aturUlang);
}
function alihSuara() {
  suara.hidupkan(); suara.aturBisu(!suara.bisu);
  $("#tombol-suara").textContent = suara.bisu ? "Suara: mati (N)" : "Suara: nyala (N)";
  $("#tombol-suara").setAttribute("aria-pressed", String(!suara.bisu));
}
function bukaBantuan() {
  jelaskan({ tempat: "Bantuan", judul: mandiri() ? "Mode Mandiri (peragaan)" : "Mode Server",
    isi: [mandiri() ? "Tidak ada server. Aturan urutan ditiru mesin peragaan di peramban; sidik jari SHA-256 dan rantai HMAC audit dihitung sungguhan dengan WebCrypto. Setiap jawaban diberi label peragaan."
        : "Setiap aksi memanggil loket API server Nusantara Shield yang sama dengan dasbor. Tolakan 403, 409, dan 428 adalah jawaban server apa adanya.",
      "Berjalan: W A S D atau panah, Shift untuk berlari, atau klik lantai/benda (TPS). Kamera: seret tetikus, Q dan R memutar 45°, roda untuk jarak.",
      "Volume (bilah atas): atur Ambien, Efek, dan Alarm terpisah. Ambien diredam saat alarm berbunyi.",
      "C: dinding pantau CCTV 10 kanal (juga klik kanal di dinding timur Posko); ← → ganti kanal, Esc kembali. Layar SOC (M) > Riwayat: kronologi insiden dan rantai bukti, bisa diunduh CSV.",
      "Markas Satuan Atas: Analis Forensik bekerja otomatis saat koper tiba (pemblokir tulis, terminal). Meja forensik (E): tonton, praktik sendiri, atau playbook 6 langkah.",
      "J: misi triase SIEM (5 alarm sintetis; selidiki dengan perintah, lalu putuskan abaikan, blokir, atau eskalasi). Juga lewat Analis L1.",
      "K: Mode Komando, pandangan atas seluruh markas; klik penanda di atas ruang untuk kartu status langsung. Kursi Operator di Posko: duduk untuk Dasbor Operator.",
      "V: beralih orang pertama (FPS) dan orang ketiga (TPS). Di FPS, klik layar untuk membidik dengan tetikus; bidik benda lalu klik kiri atau E. Esc melepas tetikus.",
      "E berinteraksi (TAHAN E di Pusat Keputusan). M Layar SOC dan terminal. H sembunyikan panel. N suara. ? bantuan ini.",
      ...(S.tim ? ["Penugasan Tim: tombol 1, 2, 3 menugaskan Petugas Bukti, Teknisi OT, dan Perwira Penghubung. Peragaan; pembagian peran tim belum ada di Nusantara Shield (peta jalan)."] : []),
      "Semua data latihan sintetis; alamat IP dari blok dokumentasi RFC 5737."] });
}

async function aturUlang() {
  const r = await loket("POST", "/api/reset-demo", {});
  for (const b of Object.values(S.berkas)) if (b?.url) URL.revokeObjectURL(b.url);
  aturUlangAnimasi(); KONVOI.aktif = false; KONVOI.ditahan = null; KONVOI.berhenti = 0; KONVOI.dicek = new Set(); RS.telp.dilihat.clear(); S.riwayat = []; aturUlangForensik(); if (CCTV.zoom >= 0) tutupCCTV(); Object.assign(KURIR, { jalur: null, tahap: null }); ALARM.diterima.clear(); if (RS.blackout) pulihkanDaya(); RS.telp.antre = []; RS.telp.dering = null; if (truk) { truk.position.x = 27.3; S.berkas = {}; kurirNPC.visible = true; kurirNPC.position.set(27, 0, 1.2); kurirNPC.rotation.y = -Math.PI / 2; KONVOI.pos.forEach((q) => { q.buka = 0; }); suara.truk?.(false); if (kotakBuktiKurir) kotakBuktiKurir.visible = false; if (kotakBuktiMeja) kotakBuktiMeja.visible = false; RS.suhu = 4.0; }
  S.berkas = {}; S.bawaan = []; S.tamat = {}; S.puncak = {}; S.bonus = {}; S.turTolak = false; S.turAkhir = false; S.fokus = "ot"; gambarBawaan(); aturUlangTim();
  await segarkan();
  pemain.position.set(-14, 0, 0);
  jelaskan({ tempat: "Simulator", judul: r.ok ? "Latihan diatur ulang" : "Atur ulang ditolak",
    isi: r.ok ? ["Data latihan di server dikembalikan ke awal. Mulai lagi dari konsol latihan di Posko SOC."]
      : ["Server menolak mengatur ulang. Alat latihan tidak boleh menghapus kejadian sungguhan (insiden atau temuan dari log asli)."], hasil: r });
}

// ------------------------------------------------------------------ masuk
function pilihMode(mode) {
  S.mode = mode;
  for (const r of document.querySelectorAll('input[name="mode"]')) r.checked = r.value === mode;
  $("#isian-server").hidden = mode !== "server";
  $("#isian-mandiri").hidden = mode !== "mandiri";
  $("#masuk-sandi").required = mode === "server";
}
async function deteksiServer() {
  let ada = false;
  try { const r = await fetch("/api/health", { cache: "no-store" }); ada = r.ok && (await r.json()).status === "ok"; } catch { /* tidak ada server */ }
  const kartu = $("#kartu-server");
  if (ada) {
    $("#info-server").textContent = "Server Nusantara Shield terdeteksi di alamat ini.";
    pilihMode("server");
  } else {
    kartu.classList.add("mati"); kartu.querySelector("input").disabled = true;
    $("#info-server").textContent = "Server Nusantara Shield tidak terdeteksi di alamat ini, jadi hanya Mode Mandiri yang tersedia. Untuk Mode Server, buka simulator dari server Nusantara Shield (/static/simulator/).";
    pilihMode("mandiri");
  }
}
for (const r of document.querySelectorAll('input[name="mode"]')) r.addEventListener("change", () => pilihMode(r.value));

async function mulaiPermainan() {
  document.activeElement?.blur();
  $("#masuk").hidden = true; $("#hud").hidden = false;
  $("#status-mode").textContent = mandiri() ? "Sumber: mesin peragaan (Mode Mandiri)" : "Sumber: server Nusantara Shield";
  const cip = $("#pita-mode");
  cip.textContent = mandiri() ? "LATIHAN · PERAGAAN" : "LATIHAN · SERVER";
  cip.title = mandiri() ? "Mode Mandiri: aturan ditiru mesin peragaan di peramban. Tekan ? untuk rincian." : "Mode Server: setiap aksi memanggil server Nusantara Shield.";
  cip.classList.toggle("peragaan", mandiri());
  $("#sumber-peristiwa").textContent = mandiri() ? "mesin peragaan" : "server";
  if (mandiri()) $("#tautan-dasbor").hidden = true;
  bangunDunia(); if (S.tim) bangunTim(); pasangKontrol();
  await segarkan();
  if (S.tur) await mulaiTur();
  setInterval(segarkan, 1500);
  requestAnimationFrame(putar);
  // Kait uji otomatis (hanya dengan ?uji di alamat): memindahkan tokoh tanpa berjalan, untuk tangkapan layar.
  if (new URLSearchParams(location.search).has("uji")) {
    window.__uji = { ke: (id) => { const b = BENDA[id]; pemain.position.set(b.pos.x, 0, b.pos.z + (b.pos.z < -3 || (b.pos.z > 3 && b.pos.z < 9) ? 0.9 : -0.9)); },
      fps: () => { alihKamera(); return fps.aktif; }, komando: () => { alihKomando(); return KOMANDO.aktif; }, analis: () => ANALIS.map((a) => a.kegiatan), anim: () => ({ brankas: !!BRANKAS?.userData.sibuk, pintu: +(BRANKAS?.userData.pintu.rotation.y || 0).toFixed(2), printer: !!PRINTER?.userData.kertas.visible, dansat: MEJA_DANSAT.sibuk, lapsitMeja: !!MEJA_DANSAT.lapsit?.m.visible }), lambatAnim: (k) => { LAMBAT_ANIM = k; }, forensik: () => ({ jalan: FORENSIK.jalan, hasil: FORENSIK.hasil && FORENSIK.hasil.cocok, baris: FORENSIK.baris.length }), cctv: (i) => (i < 0 ? tutupCCTV() : bukaCCTV(i)), riwayat: () => (S.riwayat || []).map((r) => `${r.tahap}|${r.cam}`), praktik: (a) => (a ? aksiPraktik(a) : bukaPraktik()), perintahPraktik, markas: () => ({ tiba: !!S.berkas.diMarkas, cocok: !!S.berkas.diverifikasi, ditahan: KONVOI.ditahan || null, langkah: VERIF.langkah }), posisi: (x, z) => pemain.position.set(x, 0, z), kam: (yaw, pitch, jarak) => Object.assign(kam, { yaw, pitch, jarak, yawT: yaw, pitchT: pitch, jarakT: jarak }), tahap: () => S.tahap, tamat: (k = "ot") => !!S.tamat[k], fokus: aturFokus, babak: () => (S.tur ? babakTur().label : null), tugaskan, tim: () => TUGAS.map((t) => `${t.id}:${t.status}`) };
  }
  jelaskan({ tempat: "Markas satuan", judul: `Selamat bertugas, ${S.nama}`,
    isi: ["Anda berdiri di lorong markas. Di utara: Posko SOC (kiri) dan Ruang Server (kanan). Di selatan: Ruang Dansat (kiri) dan Ruang Genset (kanan). Gerbang timur ada di ujung lorong.",
      "Ikuti tugas di panel kiri atas. Garis hijau di lantai, panah di atas layar, dan cincin menunjuk tujuan berikutnya. Dekati benda, lalu tekan E. Tekan M untuk Layar SOC dan terminal.",
      mandiri() ? "Anda di Mode Mandiri: tidak ada server. Aturan ditiru mesin peragaan di peramban, dan setiap jawabannya diberi label peragaan."
        : "Anda di Mode Server: setiap aksi memanggil server sungguhan. Bila server menolak, alasannya ditampilkan apa adanya.",
      S.tur ? "Tur Penilai: insiden genset sudah berjalan. Ikuti tiga babak di panel kiri atas: coba jalan pintas, jalankan doktrin, lalu kendalikan dua insiden serentak dengan tim." : "",
      S.tim && !S.tur ? "Gaya Penugasan Tim: setelah menahan isolasi, Anda tidak perlu berkeliling. Tugaskan tiga anggota tim dari panel Tim (tombol 1, 2, 3) dan pantau laporan radio. Ini peragaan: server belum mengenal peran tim, jadi semua tindakan tercatat atas akun Anda." : "",
      S.peran === "operator" ? "" : "Anda masuk sebagai Pengamat. Anda boleh berkeliling, tetapi setiap tindakan yang mengubah keadaan akan ditolak (403)."].filter(Boolean),
    analogi: "Simulator penerbangan untuk posko siber: kokpitnya tiruan, tetapi aturan instrumennya sama dengan pesawat sungguhan." });
  if (S.demoAwal) mulaiDemo(S.demoAwal);
}

$("#form-masuk").addEventListener("submit", async (e) => {
  e.preventDefault();
  suara.hidupkan();   // gerakan pengguna: peramban baru mengizinkan audio di sini
  const gaya = document.querySelector('input[name="gaya"]:checked')?.value;
  S.tim = gaya === "tim" || gaya === "tur"; S.tur = gaya === "tur";
  S.demoAwal = document.querySelector('input[name="simulasi"]:checked')?.value === "demo" ? $("#masuk-preset").value : null;
  if (S.demoAwal) { S.tim = true; S.tur = false; }
  S.kualitas = $("#masuk-kualitas").value;
  $("#masuk-pesan").textContent = "";
  if (mandiri()) {
    const peran = $("#masuk-peran").value;
    S.mesin = new MesinPeragaan(peran);
    if (!crypto?.subtle) { $("#masuk-pesan").textContent = "Peramban ini tidak menyediakan WebCrypto. Buka lewat http://127.0.0.1 atau localhost."; return; }
    await S.mesin.siapkan();
    Object.assign(S, { nama: peran, peran });
    await mulaiPermainan();
    return;
  }
  const r = await loket("POST", "/api/login", { nama: $("#masuk-nama").value.trim(), sandi: $("#masuk-sandi").value });
  if (!r.ok) { $("#masuk-pesan").textContent = r.pesan; return; }
  if (r.data.wajib_ganti) { $("#masuk-pesan").textContent = "Akun ini wajib mengganti sandi awal. Ganti dulu lewat dasbor, lalu kembali ke sini."; return; }
  Object.assign(S, { token: r.data.token, nama: r.data.nama, peran: r.data.peran });
  $("#masuk-sandi").value = "";
  await mulaiPermainan();
});
deteksiServer();
