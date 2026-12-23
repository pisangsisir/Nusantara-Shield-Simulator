// SPDX-License-Identifier: GPL-3.0-only
// MESIN PERAGAAN untuk Mode Mandiri (tanpa server).
//
// Jujur tentang apa ini: BUKAN server Nusantara Shield. Mesin ini meniru sebagian kecil loket server
// (hanya yang dipakai simulator) supaya alur doktrin bisa dipelajari tanpa memasang apa pun.
// Aturan urutannya disalin dari server (app/main.py, app/telemetri.py: jalankan_soar, tandai_manual,
// syarat_pemulihan, alasan_tolak_pemutusan, _cek_laporan), dan teks penolakannya sama.
// Kriptografinya sungguhan, dihitung di peramban dengan WebCrypto:
//   - SHA-256 setiap berkas bukti latihan dan segel gabungannya,
//   - log audit berantai HMAC-SHA256 dengan kunci acak yang hanya hidup selama halaman terbuka.
// Yang TIDAK ada di sini: Brankas terenkripsi X25519, LAPSIT PDF, token server, akun, dan penyimpanan disk.
// Semua jawaban mesin ini diberi label "peragaan" di layar.

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function sha256(teks) { return hex(await crypto.subtle.digest("SHA-256", typeof teks === "string" ? enc.encode(teks) : teks)); }
const jamISO = (t = Date.now()) => new Date(t).toISOString().replace(/\.\d+Z$/, "+00:00");

class Tolak extends Error { constructor(status, pesan) { super(pesan); this.status = status; } }

const LAPOR = "LAPOR: Laporan Situasi (LAPSIT) ke Dansat & Kasi Siber (otomatis setelah semua tindakan pemutus selesai)";
// Skenario latihan: playbook, katalog SOAR, dan peringatan disalin dari app/data_contoh.py dan app/telemetri.py.
const SKENARIO = {
  sabotase_ot: {
    layanan: "listrik", nama: "Genset & Catu Daya RS Kesdam (contoh)", singkat: "Genset RS Kesdam",
    judul: "Perintah Modbus asing ke pengendali genset rumah sakit (OT)",
    langkah: [
      "AMANKAN BUKTI: rekam lalu lintas Modbus, log workstation teknisi & konfigurasi pengendali, hitung sidik jari SHA-256, catat di buku rantai bukti",
      "ISOLASI JALUR IT–OT: putus koneksi jaringan kantor ke zona kendali; genset TIDAK dimatikan, beralih ke kendali lokal",
      "BLOKIR akun & akses jarak jauh workstation teknisi, blokir alamat penyerang",
      LAPOR,
      "VERIFIKASI FISIK: teknisi memastikan genset & catu daya ruang operasi berjalan normal di lokasi",
      "PULIHKAN jalur kendali setelah konfigurasi pengendali diperiksa dan cocok",
      "EVALUASI: perketat pemisahan zona kendali (NIST SP 800-82)",
    ],
    soar: [
      { id: "amankan_bukti", langkah: 0, jenis: "bukti" },
      { id: "putus_jalur_ot", label: "Putus jalur IT–OT", langkah: 1, jenis: "pemutus" },
      { id: "cabut_akses_teknisi", label: "Cabut akses jarak jauh", langkah: 2, jenis: "pemutus" },
      { id: "pulihkan_jalur_ot", label: "Pulihkan jalur kendali", langkah: 5, jenis: "pemulihan" },
    ],
    lapor: 3,
    peringatan: [
      ["sedang", "Login jarak jauh ke workstation teknisi fasilitas dari 203.0.113.45 (cocok IOC-001)"],
      ["tinggi", "Kueri Modbus/TCP tidak biasa dari jaringan kantor ke pengendali genset 192.0.2.120:502"],
      ["kritis", "Perintah tulis Modbus asing: upaya mengubah jadwal start genset"],
    ],
    berkas: (w) => [
      { nama: "lalu-lintas-modbus.txt", isi: `# LATIHAN · ${w}\n203.0.113.45 -> 192.0.2.120:502 Modbus/TCP fungsi 6 (tulis register) x3\n192.0.2.183 -> 192.0.2.120:502 fungsi 3 (baca) x12\n` },
      { nama: "log-workstation-teknisi.txt", isi: `# LATIHAN · ${w}\nRDP masuk dari 203.0.113.45 ke 192.0.2.183 (akun teknisi_fasilitas)\n` },
      { nama: "konfigurasi-pengendali.txt", isi: `# LATIHAN · ${w}\njadwal_start=07:00 (diubah oleh 192.0.2.183)\nmode=lokal\n` },
    ],
    putus: "Jalur IT–OT diputus (perintah ke sakelar: simulasi), akses teknisi dicabut. Genset tetap menyala.",
  },
  ddos: {
    layanan: "imigrasi", nama: "Portal Layanan Pasien RSPAD Gatot Soebroto (contoh)", singkat: "Portal RSPAD",
    judul: "Banjir trafik (DDoS) membuat layanan lambat",
    langkah: [
      "AMANKAN BUKTI: rekam sampel trafik & log firewall, hitung sidik jari SHA-256, catat di buku rantai bukti",
      "AKTIFKAN perlindungan trafik dari penyedia jaringan",
      "PRIORITASKAN layanan inti, tunda fitur yang tidak penting",
      LAPOR,
      "INFORMASIKAN pengguna bahwa layanan sedang ditangani",
      "PULIHKAN kapasitas normal setelah trafik reda",
    ],
    soar: [
      { id: "amankan_bukti", langkah: 0, jenis: "bukti" },
      { id: "blokir_ip", label: "Blokir IP anomali", langkah: 1, jenis: "pemutus" },
      { id: "mode_hemat", label: "Mode hemat layanan", langkah: 2, jenis: "pendukung" },
      { id: "normalkan_kapasitas", label: "Normalkan kapasitas", langkah: 5, jenis: "pemulihan" },
    ],
    lapor: 3,
    peringatan: [
      ["sedang", "Lonjakan trafik masuk jauh di atas pola normal"],
      ["tinggi", "Permintaan dari 198.51.100.23 mendominasi (cocok IOC-002)"],
      ["kritis", "Waktu respons layanan melewati ambang batas"],
    ],
    berkas: (w) => [
      { nama: "sampel-trafik-banjir.txt", isi: `# LATIHAN · ${w}\n198.51.100.23 -> 192.0.2.10:443 TCP SYN 41.200/detik\n198.51.100.0/24 -> 192.0.2.10:443 HTTPS GET / 9.800/detik\n` },
      { nama: "log-firewall.txt", isi: `# LATIHAN · ${w}\nBATAS-LAJU terlampaui sumber=198.51.100.23 tujuan=192.0.2.10:443\n` },
      { nama: "ringkasan-aliran.csv", isi: `# LATIHAN · ${w}\nsumber,tujuan,paket,bita\n198.51.100.23,192.0.2.10:443,2471003,148260180\n` },
    ],
    putus: "Alamat banjir 198.51.100.23 diblokir dan penyaring trafik aktif (simulasi). Portal tetap melayani.",
  },
};
const PEMUTUS_GLOBAL = new Set(Object.values(SKENARIO).flatMap((s) => s.soar.filter((a) => a.jenis === "pemutus").map((a) => a.id)));
const MIN_TAHAN = 0.5;
const skenarioDari = (lid) => Object.entries(SKENARIO).find(([, s]) => s.layanan === lid);

export class MesinPeragaan {
  constructor(peran) {
    this.peran = peran;            // "operator" | "pengamat" (dipilih di layar masuk; tanpa sandi)
    this.nama = peran;
    this.urutBukti = 0; this.urutLapsit = 0; this.peristiwa = []; this.seq = 0; this.mttc = [];
    this.reset(true);
  }
  async siapkan() {
    this.kunciAudit = await crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    await this.audit("LOGIN", { peran: this.peran, mode: "mandiri" });
  }
  reset(awal = false) {
    this.ins = {}; this.bukti = {}; this.berkas = {}; this.tahan = new Map();
    if (!awal) this.catat("sedang", "Demo direset ke kondisi awal");
    else this.catat("info", "Pemantauan dimulai (Mode Mandiri, mesin peragaan di peramban). Semua data adalah data sintetis.");
  }
  catat(tingkat, pesan) { this.peristiwa.push({ seq: ++this.seq, waktu: jamISO(), tingkat, pesan }); this.peristiwa = this.peristiwa.slice(-80); }

  // ---------------------------------------------------------------- log audit berantai HMAC-SHA256 (sungguhan)
  async audit(aksi, detail = {}) {
    this.log = this.log || [];
    const sebelumnya = this.log.at(-1)?.hash || "0".repeat(64);
    const entri = { urutan: this.log.length + 1, waktu: jamISO(), aktor: this.nama, aksi, detail, hash_sebelumnya: sebelumnya };
    entri.hash = await this.segelEntri(entri);
    this.log.push(entri);
  }
  async segelEntri(e) {
    const isi = JSON.stringify([e.urutan, e.waktu, e.aktor, e.aksi, e.detail, e.hash_sebelumnya]);
    return hex(await crypto.subtle.sign("HMAC", this.kunciAudit, enc.encode(isi)));
  }
  async verifikasiAudit() {
    let sebelumnya = "0".repeat(64);
    for (const e of this.log) {
      if (e.hash_sebelumnya !== sebelumnya) return { utuh: false, jumlah: this.log.length, pesan: `Mata rantai entri #${e.urutan} putus` };
      if (await this.segelEntri(e) !== e.hash) return { utuh: false, jumlah: this.log.length, pesan: `Sidik jari entri #${e.urutan} tidak cocok` };
      sebelumnya = e.hash;
    }
    return { utuh: true, jumlah: this.log.length, hash_terakhir: sebelumnya, pesan: "Rantai audit utuh, tidak ada manipulasi terdeteksi" };
  }
  /** Alat latihan Terminal: menyunting satu entri log, untuk melihat verifikasi menangkapnya. */
  ubahLog() {
    const e = this.log.find((x) => x.aksi !== "LOGIN") || this.log[0];
    e.detail = { ...e.detail, disunting: "diam-diam" };
    return e.urutan;
  }
  /** Alat latihan Terminal: mengubah satu bita berkas bukti (insiden pertama yang punya bukti). */
  ubahBukti() {
    const lid = Object.keys(this.berkas)[0];
    if (!lid) return false;
    const b = this.berkas[lid][0];
    b.isi = b.isi.slice(0, 40) + (b.isi[40] === "X" ? "Y" : "X") + b.isi.slice(41);
    return b.nama;
  }

  // ---------------------------------------------------------------- loket tiruan
  async panggil(metode, jalur, data = {}) {
    const ubah = () => { if (this.peran !== "operator") throw new Tolak(403, "Peran Anda tidak diizinkan"); };
    if (metode === "GET" && jalur === "/api/telemetri") return this.telemetri();
    if (metode === "GET" && jalur === "/api/audit/verifikasi") return this.verifikasiAudit();
    if (metode === "GET" && jalur === "/api/audit") return { entri: this.log.slice(-20).reverse() };
    if (metode === "GET" && jalur === "/api/bukti") return { entri: Object.values(this.bukti).map((b) => ({ nomor: b.nomor, sha256: b.sha256 })) };
    if (metode === "POST" && jalur === "/api/simulasi") { ubah(); return this.simulasi(data); }
    if (metode === "POST" && jalur === "/api/tahan") {
      ubah();
      const token = crypto.randomUUID();
      this.tahan.set(token, { mulai: performance.now(), layanan: data.layanan_id, insiden: this.ins[data.layanan_id]?.id });
      return { token, minimal_ms: 600, berlaku_detik: 15 };
    }
    if (metode === "POST" && jalur === "/api/soar/jalankan") { ubah(); return this.soar(data); }
    if (metode === "POST" && jalur === "/api/playbook/langkah") { ubah(); return this.langkahManual(data); }
    if (metode === "POST" && jalur === "/api/pulihkan") { ubah(); return this.tutup(data); }
    if (metode === "POST" && jalur === "/api/reset-demo") { ubah(); this.reset(); await this.audit("RESET_DEMO"); return { ok: true }; }
    if (metode === "POST" && jalur.startsWith("/api/bukti/") && jalur.endsWith("/serahkan")) { ubah(); return this.serahkan(decodeURIComponent(jalur.split("/")[3])); }
    if (metode === "POST" && jalur === "/api/lapsit") return this.lapsit();
    throw new Tolak(404, "Loket ini hanya ada di Mode Server");
  }
  insidenDari(lid) {
    const ins = this.ins[lid];
    if (!ins) throw new Tolak(409, "Tidak ada insiden aktif di layanan ini");
    return ins;
  }
  async simulasi({ layanan_id: lid, skenario }) {
    const sk = SKENARIO[skenario];
    if (!sk || sk.layanan !== lid) throw new Tolak(422, "Mode Mandiri hanya meniru Sabotase OT pada genset dan DDoS pada portal pasien");
    if (this.ins[lid]) throw new Tolak(409, "Sudah ada insiden aktif di layanan ini");
    this.ins[lid] = { id: Math.random().toString(16).slice(2, 14), skenario, mulai: Date.now(), judul: sk.judul,
      langkah: sk.langkah, langkah_selesai: sk.langkah.map(() => false) };
    for (const [t, p] of sk.peringatan) this.catat(t, p);
    await this.audit("SIMULASI_INSIDEN", { layanan: lid, skenario });
    return { ok: true };
  }
  pakaiTahan(token, lid) {
    const t = token && this.tahan.get(token);
    const syarat = "tombol harus ditahan 0,6 detik sampai bilahnya penuh";
    if (!t) throw new Tolak(428, `Pemutusan ditolak: ${syarat} (token tahan tidak ada atau sudah dipakai)`);
    this.tahan.delete(token);
    const lama = (performance.now() - t.mulai) / 1000;
    if (t.layanan !== lid || t.insiden !== this.ins[lid]?.id) throw new Tolak(428, `Pemutusan ditolak: token tahan milik tombol atau insiden lain; ${syarat}`);
    if (lama < MIN_TAHAN) throw new Tolak(428, `Pemutusan ditolak: tombol dilepas setelah ${lama.toFixed(2).replace(".", ",")} detik; ${syarat}`);
  }
  alasanTolakPemutusan(lid) {
    return this.bukti[lid] ? null : "Bukti forensik belum diamankan. Gunakan ⚡ EKSEKUSI ISOLASI (bukti diamankan otomatis lebih dulu) atau ⚠ ISOLASI DARURAT dengan alasan tertulis";
  }
  syaratPemulihan(lid) {
    const ins = this.ins[lid];
    if (!ins) return "Tidak ada insiden aktif di layanan ini";
    const sk = SKENARIO[ins.skenario], pulih = sk.soar.filter((a) => a.jenis === "pemulihan").map((a) => a.langkah);
    if (!ins.langkah_selesai[sk.lapor]) return "Belum terisolasi: jalankan isolasi dan tunggu Laporan Situasi (LAPSIT) terkirim sebelum memulihkan";
    if (!this.bukti[lid]) return "Bukti forensik belum diamankan: pemulihan akan menghapus jejak penyerang";
    const kurang = [];
    for (let i = 0; i < Math.min(...pulih); i++) if (!ins.langkah_selesai[i]) kurang.push(i + 1);
    return kurang.length ? `Centang dulu langkah playbook ${kurang.join(", ")} sebelum memulihkan` : null;
  }
  async amankanBukti(lid) {
    const ins = this.ins[lid], sk = SKENARIO[ins.skenario], waktu = jamISO();
    // Berkas bukti LATIHAN: isi sintetis, alamat dari blok dokumentasi RFC 5737.
    const berkas = sk.berkas(waktu);
    for (const b of berkas) b.sha256 = await sha256(b.isi);
    const segel = await sha256(berkas.map((b) => `${b.nama}:${b.sha256}`).join("\n"));
    this.urutBukti += 1;
    this.berkas[lid] = berkas;
    this.bukti[lid] = { nomor: `BB-2026-${String(this.urutBukti).padStart(3, "0")}`, sha256: segel, waktu, petugas: this.nama, layanan: lid,
      lokasi: "memori peramban (Mode Mandiri, tidak terenkripsi)", berkas: berkas.map((b) => ({ nama: b.nama, sha256: b.sha256 })) };
    ins.langkah_selesai[0] = true;
    this.catat("info", `🔒 Bukti ${this.bukti[lid].nomor} diamankan: ${berkas.length} berkas, SHA-256 ${segel.slice(0, 16)}…`);
    await this.audit("BUKTI_DIAMANKAN", { layanan: lid, nomor: this.bukti[lid].nomor, sha256: segel });
  }
  /** Seperti _cek_laporan server: LAPSIT terbit sekali, hanya bila SEMUA langkah pemutus sudah selesai. */
  cekLaporan(lid) {
    const ins = this.ins[lid], sk = SKENARIO[ins.skenario];
    const pemutus = sk.soar.filter((a) => a.jenis === "pemutus");
    if (ins.langkah_selesai[sk.lapor] || !pemutus.every((a) => ins.langkah_selesai[a.langkah])) return;
    ins.langkah_selesai[sk.lapor] = true;
    this.urutLapsit += 1;
    this.mttc.push(Math.round((Date.now() - ins.mulai) / 1000));
    this.catat("info", `LAPSIT IR-2026-${String(this.urutLapsit).padStart(3, "0")} terbit ke Dansat & Kasi Siber (${sk.singkat})`);
  }
  async soar({ layanan_id: lid, aksi, tahan }) {
    const ins = this.insidenDari(lid), sk = SKENARIO[ins.skenario];
    if (PEMUTUS_GLOBAL.has(aksi) || aksi === "isolasi") this.pakaiTahan(tahan, lid);
    if (aksi === "isolasi") {
      const sisa = sk.soar.filter((a) => a.jenis === "pemutus" && !ins.langkah_selesai[a.langkah]);
      if (!sisa.length) throw new Tolak(409, "Semua tindakan pemutus untuk insiden ini sudah dijalankan");
      if (!this.bukti[lid]) await this.amankanBukti(lid);         // bukti dulu, otomatis
      await new Promise((ok) => setTimeout(ok, 1200));              // jeda terprogram, sama dengan server
      for (const a of sisa) ins.langkah_selesai[a.langkah] = true;
      this.catat("tinggi", sk.putus);
      this.cekLaporan(lid);
      await this.audit("SOAR_JALANKAN", { layanan: lid, aksi: "isolasi" });
      return { dijadwalkan: sisa.map((a) => a.id) };
    }
    let a;
    if (aksi === "pulihkan") {
      a = sk.soar.find((x) => x.jenis === "pemulihan" && !ins.langkah_selesai[x.langkah]);
      if (!a) throw new Tolak(409, this.syaratPemulihan(lid) || "Pemulihan sudah dijalankan");
    } else {
      a = sk.soar.find((x) => x.id === aksi);
      if (!a) throw new Tolak(409, "Tindakan ini tidak berlaku untuk skenario insiden tersebut");
    }
    if (ins.langkah_selesai[a.langkah]) throw new Tolak(409, "Tindakan ini sudah dijalankan");
    if (a.jenis === "bukti") { await this.amankanBukti(lid); return { dijadwalkan: [a.id] }; }
    if (a.jenis === "pemutus") {
      const alasan = this.alasanTolakPemutusan(lid);
      if (alasan) { await this.audit("SOAR_DITOLAK", { layanan: lid, aksi }); throw new Tolak(409, alasan); }
    }
    if (a.jenis === "pemulihan") {
      const alasan = this.syaratPemulihan(lid);
      if (alasan) throw new Tolak(409, alasan);
      await this.cocokkanUlang(lid);
    }
    ins.langkah_selesai[a.langkah] = true;
    this.catat("info", `SOAR ▶ ${a.label} selesai di ${sk.nama}`);
    if (a.jenis === "pemutus") this.cekLaporan(lid);
    await this.audit("SOAR_JALANKAN", { layanan: lid, aksi: a.id });
    return { dijadwalkan: [a.id] };
  }
  async cocokkanUlang(lid) {
    const bk = this.bukti[lid];
    for (const b of this.berkas[lid]) {
      if (await sha256(b.isi) !== b.sha256) {
        this.catat("kritis", `✖ Verifikasi bukti ${bk.nomor} GAGAL: pemulihan dikunci`);
        await this.audit("VERIFIKASI_GAGAL", { nomor: bk.nomor, berkas: b.nama });
        throw new Tolak(409, `Sidik jari bukti ${bk.nomor} TIDAK COCOK (${b.nama} berubah). Pemulihan dikunci; laporkan ke tim forensik`);
      }
    }
    this.catat("info", `✓ Bukti ${bk.nomor} dicocokkan ulang sebelum pemulihan: cocok`);
    await this.audit("BUKTI_DIVERIFIKASI", { nomor: bk.nomor });
  }
  /** Seperti tandai_manual server: centang manusia tunduk pada kunci urutan yang sama dengan tombol SOAR. */
  async langkahManual({ layanan_id: lid, indeks, selesai, tahan }) {
    const ins = this.insidenDari(lid), sk = SKENARIO[ins.skenario];
    if (indeks >= ins.langkah.length) throw new Tolak(422, "Nomor langkah tidak ada");
    const aksi = sk.soar.find((a) => a.langkah === indeks);
    if (aksi?.jenis === "bukti") {
      if (!selesai) throw new Tolak(409, "Bukti yang sudah diamankan tidak bisa dibatalkan: buku rantai bukti bersifat tambah-saja");
      await this.amankanBukti(lid); return { ok: true };
    }
    if (selesai && aksi?.jenis === "pemutus" && !ins.langkah_selesai[indeks]) {
      this.pakaiTahan(tahan, lid);
      const alasan = this.alasanTolakPemutusan(lid);
      if (alasan) throw new Tolak(409, alasan);
    }
    if (selesai && aksi?.jenis === "pemulihan") {
      const alasan = this.syaratPemulihan(lid);
      if (alasan) throw new Tolak(409, alasan);
      await this.cocokkanUlang(lid);
    }
    ins.langkah_selesai[indeks] = !!selesai;
    this.catat(selesai ? "info" : "sedang", `Langkah ${indeks + 1} playbook ${sk.nama} ${selesai ? "selesai" : "dibatalkan"}: ${ins.langkah[indeks].split(":")[0]}`);
    if (aksi?.jenis === "pemutus") this.cekLaporan(lid);
    await this.audit("LANGKAH_PLAYBOOK", { layanan: lid, langkah: indeks + 1, selesai });
    return { ok: true };
  }
  async tutup({ layanan_id: lid }) {
    const ins = this.insidenDari(lid), sk = SKENARIO[ins.skenario];
    if (!ins.langkah_selesai.every(Boolean)) throw new Tolak(409, "Selesaikan semua langkah playbook sebelum memulihkan");
    await this.cocokkanUlang(lid);
    delete this.ins[lid]; delete this.bukti[lid]; delete this.berkas[lid];
    this.catat("info", `${sk.nama} dipulihkan dari cadangan teruji. Insiden latihan ditutup.`);
    await this.audit("PULIHKAN_LAYANAN", { layanan: lid, skenario: ins.skenario });
    return { ok: true };
  }
  async serahkan(nomor) {
    const lid = Object.keys(this.bukti).find((k) => this.bukti[k].nomor === nomor);
    if (!lid) throw new Tolak(404, "Berita acara tidak ditemukan");
    const bk = this.bukti[lid];
    for (const b of this.berkas[lid]) if (await sha256(b.isi) !== b.sha256) throw new Tolak(409, `Bukti ${bk.nomor} tidak utuh (${b.nama} berubah); penyerahan ditolak, laporkan ke tim forensik`);
    const isi = [
      "PAKET SERAH TERIMA BUKTI · PERAGAAN (Mode Mandiri)",
      "Paket ini dibuat mesin peragaan di peramban, BUKAN Brankas Bukti server. Di server, isinya amplop",
      "terenkripsi X25519 + AES-256-GCM ke kunci satuan atasan, MANIFEST, berita acara, dan LAPSIT PDF.",
      "",
      `Nomor berita acara : ${bk.nomor}`,
      `Waktu disegel      : ${bk.waktu}`,
      `Petugas            : ${bk.petugas}`,
      `Segel SHA-256      : ${bk.sha256}`,
      "",
      "MANIFEST (SHA-256 tiap berkas; hitung ulang sendiri untuk memeriksa):",
      ...this.berkas[lid].map((b) => `  ${b.sha256}  ${b.nama}`),
      "",
      ...this.berkas[lid].flatMap((b) => [`----- ${b.nama} -----`, b.isi]),
    ].join("\n");
    await this.audit("SERAH_BUKTI", { nomor: bk.nomor });
    return new Response(new Blob([isi], { type: "text/plain" }), { headers: { "Content-Disposition": `attachment; filename="PAKET-PERAGAAN-${bk.nomor}.txt"` } });
  }
  async lapsit() {
    const v = await this.verifikasiAudit(), daftar = Object.entries(this.ins);
    const isi = [
      "LAPORAN SITUASI (LAPSIT) · PERAGAAN (Mode Mandiri, data sintetis)",
      "LAPSIT resmi berbentuk PDF dibuat server Nusantara Shield; ringkasan ini hanya untuk latihan.",
      `Dicetak: ${jamISO()} · oleh ${this.nama}`,
      "",
      "1. Insiden",
      ...(daftar.length ? daftar.map(([lid, ins]) => `   ${ins.judul} · ${SKENARIO[ins.skenario].nama}`) : ["   Tidak ada insiden aktif"]),
      "2. Kronologi",
      ...this.peristiwa.slice(-10).map((p) => `   ${p.waktu}  [${p.tingkat}] ${p.pesan}`),
      "3. Tindakan playbook",
      ...daftar.flatMap(([, ins]) => [`   ${SKENARIO[ins.skenario].singkat}:`, ...ins.langkah.map((l, i) => `   ${ins.langkah_selesai[i] ? "[x]" : "[ ]"} ${i + 1}. ${l.split(":")[0]}`)]),
      "4. Barang bukti",
      ...(Object.keys(this.bukti).length ? Object.values(this.bukti).map((b) => `   ${b.nomor} · SHA-256 ${b.sha256}`) : ["   Belum ada"]),
      "5. Integritas log audit (HMAC-SHA256, dihitung di peramban)",
      `   ${v.utuh ? "UTUH" : "RUSAK"}: ${v.pesan} (${v.jumlah} entri)`,
      "6. Pelaporan ke CSIRT (Peraturan BSSN 1/2024)",
      "   Kontak pelapor      : BELUM (tidak diatur di Mode Mandiri)",
      `   Deskripsi, kronologi: ${daftar.length ? "LENGKAP" : "—"}`,
      `   Bukti (Pasal 18)    : ${daftar.length && daftar.every(([lid]) => this.bukti[lid]) ? "LENGKAP" : "BELUM"}`,
      ...daftar.map(([, ins]) => `   Tenggat ${SKENARIO[ins.skenario].singkat}: ${new Date(ins.mulai + 864e5).toISOString().slice(0, 16).replace("T", " ")} UTC (1 x 24 jam)`),
      "7. Pengesahan",
      "   Operator jaga: ____________        Mengetahui, Dansat: ____________",
    ].join("\n");
    await this.audit("LAPSIT", {});
    return new Response(new Blob([isi], { type: "text/plain" }), { headers: { "Content-Disposition": 'attachment; filename="LAPSIT-PERAGAAN.txt"' } });
  }
  telemetri() {
    const aktif = Object.keys(this.ins).length;
    return {
      postur: { tingkat: aktif ? "kritis" : "aman" },
      layanan: Object.values(SKENARIO).map((s) => ({ id: s.layanan, nama: s.nama, singkat: s.singkat, insiden: this.ins[s.layanan] || null })),
      forensik: { insiden: Object.fromEntries(Object.entries(this.bukti).map(([lid, b]) => [lid, { bukti: b }])) },
      kpi: { mttc_rata: this.mttc.length ? Math.round(this.mttc.reduce((a, b) => a + b, 0) / this.mttc.length) : null },
      peristiwa: this.peristiwa.slice(-40),
      latihan: true,
    };
  }
}
export { Tolak, skenarioDari };
