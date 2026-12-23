// Efek suara sintetis (Web Audio API): tanpa berkas audio, semua bunyi dibangkitkan di peramban.
// Hiasan suasana saja; tidak ada bunyi yang membawa informasi yang tidak juga tampil di layar.
// Campuran: tiga bus (Ambien, Efek, Alarm) dengan prioritas Alarm > Efek > Ambien. Saat alarm berbunyi,
// bus Ambien diredam (ducking) cepat dan pulih perlahan setelah peringatan diterima. Bunyi berposisi lewat
// PannerNode; pendengar berada di tokoh, menghadap ke arah kamera.

export class Suara {
  constructor() {
    this.ctx = null; this.induk = null; this.bisu = false; this.volume = 0.7;
    this.dengungServer = null; this.dengungGenset = null; this.alarm = null; this.ruang = null;
    this.level = { ambien: 0.8, efek: 0.9, alarm: 0.8 }; this.bus = {};
    try { Object.assign(this.level, JSON.parse(localStorage.getItem("ns-sim-suara") || "{}")); } catch { /* penyimpanan tidak tersedia */ }
  }
  /** Peramban hanya mengizinkan audio setelah gerakan pengguna: panggil dari klik atau tombol. */
  hidupkan() {
    if (this.ctx) { if (this.ctx.state === "suspended") this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.induk = this.ctx.createGain(); this.induk.gain.value = this.bisu ? 0 : this.volume;
    // Kompresor ringan agar puncak bunyi tidak memekakkan.
    const komp = this.ctx.createDynamicsCompressor(); komp.threshold.value = -18; komp.ratio.value = 4;
    this.induk.connect(komp).connect(this.ctx.destination);
    for (const k of ["ambien", "efek", "alarm"]) { const g = this.ctx.createGain(); g.gain.value = this.level[k]; this.bus[k] = g; }
    this.redam = this.ctx.createGain(); this.bus.ambien.connect(this.redam).connect(this.induk);   // titik ducking
    this.bus.efek.connect(this.induk); this.bus.alarm.connect(this.induk);
    this.derau = this._bufferDerau(2);
    this.ruang = this._latar(); this.dengungServer = this._dengungServer(); this.dengungGenset = this._dengungGenset();
    this.alarm = this._alarm();
  }
  aturBisu(b) {
    this.bisu = b;
    if (this.induk) this.induk.gain.setTargetAtTime(b ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }
  get siap() { return !!this.ctx && this.ctx.state === "running"; }
  /** Pengatur volume per bus (0..1), disimpan di peramban bila boleh. */
  aturLevel(bus, v) {
    this.level[bus] = v;
    if (this.bus[bus]) this.bus[bus].gain.setTargetAtTime(v, this.ctx.currentTime, 0.05);
    try { localStorage.setItem("ns-sim-suara", JSON.stringify(this.level)); } catch { /* abaikan */ }
  }
  /** Pendengar 3D: posisi tokoh (setinggi telinga), menghadap arah kamera. */
  dengar(x, z, fx, fz) {
    if (!this.ctx) return;
    const L = this.ctx.listener, t = this.ctx.currentTime;
    if (L.positionX) { L.positionX.setTargetAtTime(x, t, 0.05); L.positionY.setTargetAtTime(1.6, t, 0.05); L.positionZ.setTargetAtTime(z, t, 0.05);
      L.forwardX.setTargetAtTime(fx, t, 0.05); L.forwardY.setTargetAtTime(0, t, 0.05); L.forwardZ.setTargetAtTime(fz, t, 0.05); L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(x, 1.6, z); L.setOrientation(fx, 0, fz, 0, 1, 0); }
  }
  /** Tujuan bunyi: panner di posisi dunia (x, z) bila ada, lalu ke bus. Panner dilepas setelah bunyi selesai. */
  _di(pos, bus = "efek", y = 1.2) {
    const tujuan = this.bus[bus] || this.induk;
    if (!pos) return tujuan;
    const p = this.ctx.createPanner();
    p.panningModel = "equalpower"; p.distanceModel = "inverse"; p.refDistance = 2.5; p.maxDistance = 40; p.rolloffFactor = 1.3;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, y, pos.z);
    p.connect(tujuan); setTimeout(() => p.disconnect(), 4000);
    return p;
  }

  // ---------------------------------------------------------------- bahan dasar
  _bufferDerau(detik) {
    const b = this.ctx.createBuffer(1, this.ctx.sampleRate * detik, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  _sumberDerau(ulang = true) { const s = this.ctx.createBufferSource(); s.buffer = this.derau; s.loop = ulang; return s; }
  _nada(frek, tipe, mulai, lama, puncak, tujuan = this.bus.efek, akhirFrek) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = tipe; o.frequency.setValueAtTime(frek, mulai);
    if (akhirFrek) o.frequency.exponentialRampToValueAtTime(akhirFrek, mulai + lama);
    g.gain.setValueAtTime(0.0001, mulai);
    g.gain.exponentialRampToValueAtTime(puncak, mulai + Math.min(0.012, lama / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, mulai + lama);
    o.connect(g).connect(tujuan); o.start(mulai); o.stop(mulai + lama + 0.02);
  }
  _letup(mulai, lama, frek, q, puncak, tipe = "bandpass", tujuan = this.bus.efek) {
    const s = this._sumberDerau(false), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = tipe; f.frequency.value = frek; f.Q.value = q;
    g.gain.setValueAtTime(puncak, mulai); g.gain.exponentialRampToValueAtTime(0.0001, mulai + lama);
    s.connect(f).connect(g).connect(tujuan); s.start(mulai, Math.random()); s.stop(mulai + lama + 0.02);
  }

  // ---------------------------------------------------------------- suasana menerus
  _latar() {     // ruang operasi: aliran AC (derau rendah), kipas konsol (pita tengah), dengung listrik layar 60 Hz
    const g = this.ctx.createGain(); g.gain.value = 0.08; g.connect(this.bus.ambien);
    const s = this._sumberDerau(), f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 380;
    const gs = this.ctx.createGain(); gs.gain.value = 0.8; s.connect(f).connect(gs).connect(g); s.start();
    const k = this._sumberDerau(), fk = this.ctx.createBiquadFilter(); fk.type = "bandpass"; fk.frequency.value = 720; fk.Q.value = 0.9;
    const gk = this.ctx.createGain(); gk.gain.value = 0.25; k.connect(fk).connect(gk).connect(g); k.start(0.7);
    const h = this.ctx.createOscillator(); h.type = "sine"; h.frequency.value = 60;
    this.humSOC = this.ctx.createGain(); this.humSOC.gain.value = 0.1; h.connect(this.humSOC).connect(g); h.start();
    return g;
  }
  _dengungServer() {   // kipas rak: derau pita tengah + nada 120 Hz
    const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.bus.ambien);
    const s = this._sumberDerau(), f = this.ctx.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 0.7;
    const gs = this.ctx.createGain(); gs.gain.value = 0.5; s.connect(f).connect(gs).connect(g); s.start();
    const o = this.ctx.createOscillator(); o.type = "sine"; o.frequency.value = 120;
    const go = this.ctx.createGain(); go.gain.value = 0.18; o.connect(go).connect(g); o.start();
    return g;
  }
  _dengungGenset() {   // mesin diesel: gigi gergaji 48 Hz bergetar pelan, disaring
    const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.bus.ambien);
    const o = this.ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = 48;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 6.5; const lg = this.ctx.createGain(); lg.gain.value = 1.6;
    lfo.connect(lg).connect(o.frequency); lfo.start();
    const f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 260;
    const go = this.ctx.createGain(); go.gain.value = 0.55; o.connect(f).connect(go).connect(g); o.start();
    const s = this._sumberDerau(), fs = this.ctx.createBiquadFilter(); fs.type = "lowpass"; fs.frequency.value = 180;
    const gs = this.ctx.createGain(); gs.gain.value = 0.5; s.connect(fs).connect(gs).connect(g); s.start();
    return g;
  }
  _alarm() {           // dua nada bergantian, lembut; hidup bila postur KRITIS
    const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.bus.alarm);
    const o = this.ctx.createOscillator(); o.type = "triangle"; o.frequency.value = 660;
    const lfo = this.ctx.createOscillator(); lfo.type = "square"; lfo.frequency.value = 1.1;
    const lg = this.ctx.createGain(); lg.gain.value = 110; lfo.connect(lg).connect(o.frequency);
    const go = this.ctx.createGain(); go.gain.value = 0.09; o.connect(go).connect(g); o.start(); lfo.start();
    this.alarmNode = [o, lfo, lg];
    return g;
  }
  /** Dipanggil tiap bingkai: kekerasan dengung menurut jarak tokoh ke rak dan genset. */
  /** alarm: null | "ot" (merah, cepat: menyangkut nyawa) | "ddos" (amber, sedang). redam: Operator sudah menerima peringatan. */
  suasana({ jarakServer, jarakGenset, alarm, redam, gensetMati, ruang = null, postur = "aman" }) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, dekat = (d, r) => Math.max(0, 1 - d / r) ** 1.6, dalamSOC = ruang === "posko";
    // Ruang Server paling bising (kipas rak), Posko sedang (AC, kipas konsol), lorong paling tenang.
    this.dengungServer.gain.setTargetAtTime(0.2 * dekat(jarakServer, 11), t, 0.15);
    this.dengungGenset.gain.setTargetAtTime(gensetMati ? 0 : 0.22 * dekat(jarakGenset, 13), t, 0.15);
    this.ruang.gain.setTargetAtTime(gensetMati ? 0.03 : dalamSOC ? 0.11 : ruang ? 0.07 : 0.045, t, 0.3);
    this.humSOC.gain.setTargetAtTime(gensetMati ? 0.0001 : dalamSOC ? 0.16 : 0.06, t, 0.3);
    // Ducking: alarm aktif dan belum diterima -> ambien turun cepat; setelah diterima (X) pulih perlahan.
    const genting = alarm && !redam;
    this.redam.gain.setTargetAtTime(genting ? 0.3 : 1, t, genting ? 0.06 : 0.9);
    // Denyut telemetri di Posko, temponya mengikuti postur (AMAN / WASPADA / KRITIS / PADAM).
    const jeda = gensetMati ? 3.2 : postur === "kritis" ? 2.2 : postur === "waspada" ? 3.0 : 5.5;
    if (dalamSOC && t - (this._denyut || 0) > jeda) {
      this._denyut = t; const ke = this.bus.ambien;
      if (gensetMati) this._nada(1480, "sine", t, 0.1, 0.05, ke);
      else if (postur === "kritis") { this._nada(880, "sine", t, 0.08, 0.04, ke); this._nada(1046, "sine", t + 0.11, 0.09, 0.04, ke); }
      else if (postur === "waspada") { this._nada(660, "sine", t, 0.09, 0.035, ke); this._nada(784, "sine", t + 0.13, 0.09, 0.03, ke); }
      else this._nada(523.25, "sine", t, 0.14, 0.022, ke, 659.25);
    }
    if (alarm !== this._polaAlarm) {
      this._polaAlarm = alarm;
      const [o, lfo, lg] = this.alarmNode;
      if (alarm === "ot") { o.frequency.setValueAtTime(760, t); lfo.frequency.setValueAtTime(2.4, t); lg.gain.setValueAtTime(170, t); }
      if (alarm === "ddos") { o.frequency.setValueAtTime(540, t); lfo.frequency.setValueAtTime(0.9, t); lg.gain.setValueAtTime(70, t); }
    }
    this.alarm.gain.setTargetAtTime(alarm && !redam ? (alarm === "ot" ? 0.55 : 0.35) : 0, t, 0.25);
    if (alarm && redam && t - (this._ping || 0) > 6) { this._ping = t; this._nada(alarm === "ot" ? 990 : 740, "sine", t, 0.25, 0.08, this.bus.alarm); }
  }

  // ---------------------------------------------------------------- bunyi sesaat
  langkah(lari) {
    if (!this.siap) return;
    const t = this.ctx.currentTime;
    this._letup(t, 0.07, lari ? 260 : 200, 1.2, lari ? 0.32 : 0.22, "lowpass");
    this._letup(t, 0.03, 2400, 2, 0.04);
  }
  ketik() {
    if (!this.siap) return;
    const t = this.ctx.currentTime;
    this._letup(t, 0.025, 3200 + Math.random() * 900, 4, 0.18);
  }
  bip() { if (this.siap) this._nada(1320, "square", this.ctx.currentTime, 0.07, 0.06); }
  interaksi() { if (this.siap) { const t = this.ctx.currentTime; this._nada(880, "sine", t, 0.06, 0.12); this._nada(1320, "sine", t + 0.05, 0.08, 0.1); } }
  terima() {        // akor naik: aksi diterima
    if (!this.siap) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((f, i) => this._nada(f, "triangle", t + i * 0.07, 0.35, 0.14));
  }
  tolak() {         // dengung rendah dua kali: ditolak (403/409/428)
    if (!this.siap) return;
    const t = this.ctx.currentTime;
    this._nada(150, "sawtooth", t, 0.18, 0.18, this.bus.efek, 110); this._nada(150, "sawtooth", t + 0.22, 0.24, 0.18, this.bus.efek, 100);
  }
  segel() {         // bunyi pita segel ditarik lalu stempel
    if (!this.siap) return;
    const t = this.ctx.currentTime;
    const s = this._sumberDerau(false), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = "bandpass"; f.Q.value = 3; f.frequency.setValueAtTime(800, t); f.frequency.exponentialRampToValueAtTime(3500, t + 0.35);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    s.connect(f).connect(g).connect(this.bus.efek); s.start(t); s.stop(t + 0.4);
    this._nada(95, "sine", t + 0.45, 0.25, 0.5, this.bus.efek, 55);
    this._letup(t + 0.45, 0.06, 1500, 1, 0.3);
  }
  cetak(pos) {      // printer: tarikan kertas lalu deret ketukan kepala cetak
    if (!this.siap) return;
    const t = this.ctx.currentTime, ke = this._di(pos);
    this._letup(t, 0.25, 600, 0.8, 0.18, "bandpass", ke);
    for (let i = 0; i < 14; i++) this._letup(t + 0.3 + i * 0.075, 0.05, 1900 + (i % 3) * 300, 6, 0.2, "bandpass", ke);
    this._letup(t + 1.4, 0.35, 900, 0.7, 0.16, "bandpass", ke);
  }
  sakelar() { if (this.siap) { const t = this.ctx.currentTime; this._letup(t, 0.04, 2500, 3, 0.4); this._nada(220, "square", t + 0.02, 0.05, 0.08); } }
  tahan(p) {        // nada naik selama TAHAN E: p = 0..1
    if (!this.siap) return;
    this._nada(300 + p * 600, "sine", this.ctx.currentTime, 0.06, 0.05);
  }
  radio() {         // kresek radio genggam lalu dua nada pendek
    if (!this.siap) return;
    const t = this.ctx.currentTime;
    this._letup(t, 0.09, 2200, 1.5, 0.14); this._nada(990, "square", t + 0.09, 0.05, 0.05); this._nada(1320, "square", t + 0.16, 0.05, 0.05);
  }
  /** Mesin kendaraan kurir: dengung diesel menyala selama konvoi berjalan. */
  truk(nyala) {
    if (!this.siap) return;
    if (!this._truk) {
      const g = this.ctx.createGain(); g.gain.value = 0; g.connect(this.bus.ambien);
      const o = this.ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = 62;
      const lfo = this.ctx.createOscillator(); lfo.frequency.value = 9; const lg = this.ctx.createGain(); lg.gain.value = 3; lfo.connect(lg).connect(o.frequency); lfo.start();
      const f = this.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 320; o.connect(f).connect(g); o.start();
      this._truk = g;
    }
    this._truk.gain.setTargetAtTime(nyala ? 0.12 : 0, this.ctx.currentTime, 0.4);
  }
  palang() {        // motor palang pintu: dengung naik lalu bunyi kunci
    if (!this.siap) return;
    const t = this.ctx.currentTime;
    this._nada(180, "square", t, 0.9, 0.05, this.bus.efek, 260); this._letup(t + 0.95, 0.06, 1800, 2, 0.25);
  }
  /** Ketikan analis di kejauhan: makin dekat makin jelas. */
  ketikLatar(jarak) {
    if (!this.siap || jarak > 10) return;
    const t = this.ctx.currentTime, kuat = 0.12 * (1 - jarak / 10);
    for (let i = 0; i < 4; i++) this._letup(t + i * (0.07 + Math.random() * 0.06), 0.02, 3000 + Math.random() * 1200, 4, kuat);
  }
  telepon(pos) {    // dering telepon meja, dua kali
    if (!this.siap) return;
    const t = this.ctx.currentTime, ke = this._di(pos, "efek", 0.9);
    for (const d of [0, 0.5]) for (let i = 0; i < 8; i++) this._nada(i % 2 ? 1180 : 940, "sine", t + d + i * 0.045, 0.04, 0.06, ke);
  }
  padam() {         // genset mati mendadak: putaran mesin turun lalu hening
    if (!this.siap) return;
    const t = this.ctx.currentTime;
    this._nada(70, "sawtooth", t, 1.6, 0.3, this.bus.efek, 18); this._letup(t + 0.1, 0.4, 300, 0.7, 0.3, "lowpass");
  }
  /** Ketikan analis dari posisinya (ambien, makin dekat makin jelas). */
  ketikDi(pos) {
    if (!this.siap) return;
    const t = this.ctx.currentTime, ke = this._di(pos, "ambien", 0.8);
    for (let i = 0; i < 4; i++) this._letup(t + i * (0.07 + Math.random() * 0.06), 0.02, 3000 + Math.random() * 1200, 4, 0.14, "bandpass", ke);
  }
  /** Langkah tokoh lain (lebih pelan dari langkah Operator). */
  langkahDi(pos, kuat = 0.12) {
    if (!this.siap) return;
    const t = this.ctx.currentTime, ke = this._di(pos, "efek", 0.1);
    this._letup(t, 0.06, 220, 1.2, kuat, "lowpass", ke); this._letup(t, 0.025, 2400, 2, kuat * 0.15, "bandpass", ke);
  }
  kursi(pos) {      // derit kursi: pita sempit menyapu naik, lalu ketuk roda
    if (!this.siap) return;
    const t = this.ctx.currentTime, ke = this._di(pos, "efek", 0.5);
    const s = this._sumberDerau(false), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = "bandpass"; f.Q.value = 14; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(560, t + 0.22);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    s.connect(f).connect(g).connect(ke); s.start(t); s.stop(t + 0.3);
    this._letup(t + 0.27, 0.04, 1200, 2, 0.12, "bandpass", ke);
  }
  kertas(pos) {     // gemeresik kertas
    if (!this.siap) return;
    const t = this.ctx.currentTime, ke = this._di(pos, "efek", 0.9);
    const s = this._sumberDerau(false), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = "bandpass"; f.Q.value = 0.8; f.frequency.setValueAtTime(2500, t); f.frequency.linearRampToValueAtTime(4200, t + 0.2);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    s.connect(f).connect(g).connect(ke); s.start(t); s.stop(t + 0.3);
  }
  tulis(pos) {      // gores pena di kertas
    if (!this.siap) return;
    const t = this.ctx.currentTime, ke = this._di(pos, "efek", 0.9);
    for (let i = 0; i < 5; i++) this._letup(t + i * 0.05, 0.045, 3800 + Math.random() * 1600, 2.5, 0.06, "highpass", ke);
  }
  stempel(pos) {    // cap stempel: dentum pendek
    if (!this.siap) return;
    const t = this.ctx.currentTime, ke = this._di(pos, "efek", 0.9);
    this._nada(110, "sine", t, 0.16, 0.4, ke, 60); this._letup(t, 0.05, 900, 1, 0.25, "bandpass", ke);
  }
  /** Brankas: "kunci" (klik roda kombinasi), "buka" (baut lepas + derit engsel), "tutup" (dentum baja). */
  brankas(tahap, pos) {
    if (!this.siap) return;
    const t = this.ctx.currentTime, ke = this._di(pos, "efek", 1.1);
    if (tahap === "kunci") for (let i = 0; i < 7; i++) this._letup(t + i * 0.09 + Math.random() * 0.02, 0.018, 4200, 6, 0.12, "bandpass", ke);
    else if (tahap === "buka") {
      this._letup(t, 0.07, 1500, 3, 0.25, "bandpass", ke); this._nada(140, "square", t, 0.05, 0.05, ke);
      const o = this.ctx.createOscillator(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
      o.type = "sawtooth"; o.frequency.setValueAtTime(95, t + 0.1); o.frequency.linearRampToValueAtTime(150, t + 0.75);
      f.type = "bandpass"; f.frequency.value = 900; f.Q.value = 8;
      g.gain.setValueAtTime(0.0001, t + 0.1); g.gain.exponentialRampToValueAtTime(0.09, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
      o.connect(f).connect(g).connect(ke); o.start(t + 0.1); o.stop(t + 0.85);
    } else { this._nada(70, "sine", t + 0.5, 0.3, 0.5, ke, 38); this._letup(t + 0.5, 0.12, 400, 0.8, 0.3, "lowpass", ke); this._letup(t + 0.62, 0.04, 2600, 4, 0.12, "bandpass", ke); }
  }
  /** Obrolan radio teredam: suku kata tanpa kata (derau pita suara), diapit bunyi squelch. */
  obrolanRadio(pos) {
    if (!this.siap) return;
    const t = this.ctx.currentTime, ke = this._di(pos, "ambien", 1.0);
    this._letup(t, 0.06, 2600, 1.5, 0.08, "bandpass", ke);
    let w = t + 0.08; const n = 7 + Math.floor(Math.random() * 6);
    for (let i = 0; i < n; i++) { const l = 0.06 + Math.random() * 0.1; this._letup(w, l, 900 + Math.random() * 700, 3, 0.07, "bandpass", ke); w += l + 0.03 + Math.random() * 0.08; }
    this._letup(w + 0.02, 0.12, 3000, 1, 0.06, "bandpass", ke);
  }
  serah() {         // kertas/map berpindah tangan
    if (!this.siap) return;
    const t = this.ctx.currentTime;
    this._letup(t, 0.18, 1800, 0.6, 0.12); this._letup(t + 0.12, 0.12, 2600, 0.8, 0.08);
  }
}
