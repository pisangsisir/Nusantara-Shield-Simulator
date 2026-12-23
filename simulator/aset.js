// Aset prosedural: tekstur dari <canvas> dan properti 3D rakitan bentuk dasar.
// Tanpa berkas gambar atau model dari luar; tanpa lambang, insignia, atau atribut satuan.
import * as THREE from "./vendor/three.min.js";

// ------------------------------------------------------------------ tekstur
function kanvas(w, h = w) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
function jadiTekstur(c, ulangX = 1, ulangY = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(ulangX, ulangY);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function bintik(g, w, h, jumlah, alfa) {
  for (let i = 0; i < jumlah; i++) {
    g.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${Math.random() * alfa})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}
const cache = new Map();
function sekali(kunci, buat) { if (!cache.has(kunci)) cache.set(kunci, buat()); return cache.get(kunci).clone(); }

/** Ubin lantai: petak 4×4 per tekstur dengan nat gelap dan bintik halus. */
export function teksturUbin(dasar, nat = "#0c121b", petak = 4) {
  return sekali(`ubin${dasar}${nat}${petak}`, () => {
    const [c, g] = kanvas(512), s = 512 / petak;
    g.fillStyle = dasar; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < petak; i++) for (let j = 0; j < petak; j++) {
      g.fillStyle = `rgba(255,255,255,${0.015 + Math.random() * 0.035})`; g.fillRect(i * s, j * s, s, s);
    }
    bintik(g, 512, 512, 2500, 0.08);
    g.strokeStyle = nat; g.lineWidth = 4;
    for (let i = 0; i <= petak; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, 512); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(512, i * s); g.stroke(); }
    return jadiTekstur(c);
  });
}
/** Lantai server: pelat lantai angkat berlubang. */
export function teksturLantaiAngkat() {
  return sekali("angkat", () => {
    const [c, g] = kanvas(512);
    g.fillStyle = "#2c3140"; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x = i * 256, y = j * 256;
      g.fillStyle = "#363c4e"; g.fillRect(x + 4, y + 4, 248, 248);
      if ((i + j) % 2 === 0) { g.fillStyle = "#1a1e29"; for (let a = 0; a < 12; a++) for (let b = 0; b < 12; b++) { g.beginPath(); g.arc(x + 22 + a * 19, y + 22 + b * 19, 4, 0, 7); g.fill(); } }
    }
    bintik(g, 512, 512, 1500, 0.06);
    return jadiTekstur(c);
  });
}
/** Beton lorong dengan garis jalur kuning di tepi. */
export function teksturBeton(dasar = "#6c7480") {
  return sekali(`beton${dasar}`, () => {
    const [c, g] = kanvas(512);
    g.fillStyle = dasar; g.fillRect(0, 0, 512, 512);
    bintik(g, 512, 512, 9000, 0.09);
    g.strokeStyle = "rgba(0,0,0,.25)"; g.lineWidth = 2; g.strokeRect(0, 0, 512, 512);
    return jadiTekstur(c);
  });
}
export function teksturRumput() {
  return sekali("rumput", () => {
    const [c, g] = kanvas(512);
    g.fillStyle = "#33452f"; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) { g.fillStyle = `hsl(${95 + Math.random() * 30},${25 + Math.random() * 20}%,${18 + Math.random() * 14}%)`; g.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 3 + Math.random() * 3); }
    return jadiTekstur(c);
  });
}
/** Dinding panel: sambungan tegak, alur datar, dan plin gelap di bawah. Peta UV: tinggi 2,6 m = 1 tekstur. */
export function teksturDinding(dasar = "#8d99ab") {
  return sekali(`dinding${dasar}`, () => {
    const [c, g] = kanvas(512);
    g.fillStyle = dasar; g.fillRect(0, 0, 512, 512);
    const grad = g.createLinearGradient(0, 0, 0, 512); grad.addColorStop(0, "rgba(255,255,255,.08)"); grad.addColorStop(1, "rgba(0,0,0,.18)");
    g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
    bintik(g, 512, 512, 3000, 0.05);
    g.fillStyle = "rgba(0,0,0,.28)"; g.fillRect(0, 0, 3, 512); g.fillRect(256, 0, 3, 512);
    g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(0, 200, 512, 4);
    g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(0, 204, 512, 2);
    g.fillStyle = "#283140"; g.fillRect(0, 466, 512, 46);           // plin
    return jadiTekstur(c);
  });
}
/** Garis peringatan kuning-hitam diagonal. */
export function teksturPeringatan() {
  return sekali("peringatan", () => {
    const [c, g] = kanvas(256, 64);
    g.fillStyle = "#e8b512"; g.fillRect(0, 0, 256, 64);
    g.fillStyle = "#14161b";
    for (let x = -64; x < 320; x += 48) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 24, 64); g.lineTo(x + 88, 0); g.lineTo(x + 64, 0); g.fill(); }
    bintik(g, 256, 64, 600, 0.15);
    return jadiTekstur(c);
  });
}
/** Pintu rak: pelat logam berlubang heksagon. */
export function teksturRak() {
  return sekali("rak", () => {
    const [c, g] = kanvas(256, 512);
    g.fillStyle = "#151a24"; g.fillRect(0, 0, 256, 512);
    g.fillStyle = "#06080c";
    for (let y = 10; y < 500; y += 11) for (let x = 12 + ((y / 11) % 2) * 6; x < 244; x += 12) { g.beginPath(); g.arc(x, y, 3.6, 0, 7); g.fill(); }
    g.fillStyle = "#2a3242"; g.fillRect(0, 0, 256, 6); g.fillRect(0, 506, 256, 6); g.fillRect(0, 0, 6, 512); g.fillRect(250, 0, 6, 512);
    g.fillStyle = "#8b95a8"; g.fillRect(226, 230, 10, 60);          // gagang
    return jadiTekstur(c);
  });
}
export function teksturKisi() {
  return sekali("kisi", () => {
    const [c, g] = kanvas(256);
    g.fillStyle = "#3b4520"; g.fillRect(0, 0, 256, 256);
    for (let y = 8; y < 256; y += 14) { g.fillStyle = "#1b2010"; g.fillRect(10, y, 236, 7); g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(10, y + 7, 236, 1); }
    return jadiTekstur(c);
  });
}
export function teksturKayu() {
  return sekali("kayu", () => {
    const [c, g] = kanvas(512, 128);
    g.fillStyle = "#5a3c24"; g.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? "30,18,8" : "120,84,50"},${0.15 + Math.random() * 0.25})`; g.lineWidth = 1 + Math.random() * 2; g.beginPath(); const y = Math.random() * 128; g.moveTo(0, y); g.bezierCurveTo(170, y + Math.random() * 10 - 5, 340, y + Math.random() * 10 - 5, 512, y); g.stroke(); }
    return jadiTekstur(c);
  });
}

// ------------------------------------------------------------------ bahan
export const bahan = {
  standar: (warna, opsi = {}) => new THREE.MeshStandardMaterial({ color: warna, roughness: 0.75, metalness: 0.1, ...opsi }),
  logam: (warna = 0x9aa3b2, kasar = 0.35) => new THREE.MeshStandardMaterial({ color: warna, roughness: kasar, metalness: 0.8 }),
  pijar: (warna, kuat = 1.5) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: warna, emissiveIntensity: kuat }),
  tekstur: (map, opsi = {}) => new THREE.MeshStandardMaterial({ map, roughness: 0.8, metalness: 0.05, ...opsi }),
};

// ------------------------------------------------------------------ properti rakitan
function jala(geo, mat, x = 0, y = 0, z = 0, bayang = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = bayang; m.receiveShadow = true; return m;
}
const kotakG = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const silinder = (r1, r2, h, seg = 16) => new THREE.CylinderGeometry(r1, r2, h, seg);

/** Layar monitor bersama: satu kanvas animasi grafik lalu lintas, dipakai banyak monitor. */
export class LayarGrafik {
  constructor(normal = "TELEMETRI NORMAL", genting = "ANOMALI TERDETEKSI") {
    this.label = [normal, genting];
    [this.c, this.g] = kanvas(512, 320);
    this.tekstur = new THREE.CanvasTexture(this.c); this.tekstur.colorSpace = THREE.SRGBColorSpace;
    this.data = Array.from({ length: 64 }, () => 0.3 + Math.random() * 0.2);
    this.bahan = new THREE.MeshBasicMaterial({ map: this.tekstur, toneMapped: false });
    this.terakhir = 0;
  }
  perbarui(sekarang, genting) {
    if (sekarang - this.terakhir < 140) return; this.terakhir = sekarang;
    const g = this.g, w = 512, h = 320;
    this.data.shift(); this.data.push(Math.max(0.05, Math.min(0.95, this.data.at(-1) + (Math.random() - 0.5) * 0.18 + (genting ? 0.06 : -0.02))));
    g.fillStyle = "#06101d"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(90,130,180,.18)"; g.lineWidth = 1;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, h); g.stroke(); }
    for (let y = 40; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = genting ? "#ff5d6c" : "#3ee08f"; g.font = "700 26px ui-monospace, monospace";
    g.fillText(this.label[genting ? 1 : 0], 14, 30);
    g.strokeStyle = genting ? "#ff5d6c" : "#3ee08f"; g.lineWidth = 3; g.beginPath();
    this.data.forEach((v, i) => { const x = i * (w / 63), y = h - v * (h - 50); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    g.fillStyle = genting ? "rgba(255,93,108,.12)" : "rgba(62,224,143,.10)"; g.lineTo(w, h); g.lineTo(0, h); g.fill();
    this.tekstur.needsUpdate = true;
  }
}

export function kursi() {
  const g = new THREE.Group(), hitam = bahan.standar(0x1a1f29), logam = bahan.logam(0x5d6676);
  g.add(jala(kotakG(0.55, 0.08, 0.55), hitam, 0, 0.5, 0));
  g.add(jala(kotakG(0.52, 0.6, 0.07), hitam, 0, 0.85, 0.26));
  g.add(jala(silinder(0.035, 0.035, 0.42), logam, 0, 0.27, 0));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; const k = jala(kotakG(0.04, 0.04, 0.32), logam, Math.sin(a) * 0.16, 0.05, Math.cos(a) * 0.16); k.rotation.y = a; g.add(k); }
  return g;
}
/** Meja kerja SOC: daun meja, kaki, monitor miring berlayar grafik, papan ketik, tetikus. */
export function mejaKerja(lebar, layar, jumlahMonitor = 2) {
  const g = new THREE.Group();
  const daun = bahan.standar(0x2a3242, { roughness: 0.5 }), kaki = bahan.logam(0x3c4454), bingkai = bahan.standar(0x0d1118, { roughness: 0.4 });
  g.add(jala(kotakG(lebar, 0.06, 1.1), daun, 0, 0.78, 0));
  g.add(jala(kotakG(lebar, 0.03, 0.04), bahan.pijar(0x2aa874, 0.9), 0, 0.76, 0.55, false));   // lis lampu tepi depan
  for (const x of [-lebar / 2 + 0.08, lebar / 2 - 0.08]) g.add(jala(kotakG(0.06, 0.76, 0.9), kaki, x, 0.38, 0));
  g.add(jala(kotakG(lebar - 0.2, 0.5, 0.03), kaki, 0, 0.45, -0.42));
  // Sisi pengguna = +z lokal; monitor di belakang meja menghadap +z, yang di tepi agak menoleh ke tengah.
  const jarak = Math.min(0.75, (lebar - 0.4) / jumlahMonitor);
  for (let i = 0; i < jumlahMonitor; i++) {
    const x = (i - (jumlahMonitor - 1) / 2) * jarak;
    const m = new THREE.Group(); m.position.set(x, 0.81, -0.28); m.rotation.y = -x * 0.5;
    m.add(jala(silinder(0.12, 0.14, 0.02), bingkai, 0, 0.01, 0));
    m.add(jala(kotakG(0.05, 0.3, 0.04), bingkai, 0, 0.16, -0.02));
    m.add(jala(kotakG(0.66, 0.4, 0.03), bingkai, 0, 0.42, 0));
    const l = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), layar); l.position.set(0, 0.42, 0.017); m.add(l);
    g.add(m);
  }
  g.add(jala(kotakG(0.48, 0.02, 0.16), bahan.standar(0x10141b), 0, 0.82, 0.22));
  g.add(jala(kotakG(0.07, 0.025, 0.11), bahan.standar(0x10141b), 0.36, 0.82, 0.22));
  return g;
}
/** Printer LAPSIT: celah dan baki keluar di sisi -z lokal (pasang dengan rotasi π agar menghadap pengguna).
 *  userData.kertas meluncur keluar dari celah saat mencetak (dianimasikan sim.js). */
export function printer() {
  const g = new THREE.Group(), badan = bahan.standar(0xd9dee6, { roughness: 0.55 }), gelap = bahan.standar(0x2a2f38);
  g.add(jala(kotakG(1, 0.62, 0.75), bahan.standar(0x3a4150), 0, 0.31, 0));           // lemari bawah
  g.add(jala(kotakG(0.9, 0.36, 0.66), badan, 0, 0.8, 0));
  g.add(jala(kotakG(0.62, 0.03, 0.32), gelap, 0, 0.99, 0.05));
  g.add(jala(kotakG(0.56, 0.03, 0.03), bahan.standar(0x05080d), 0, 0.76, -0.33, false)); // celah keluar kertas
  g.add(jala(kotakG(0.56, 0.03, 0.36), gelap, 0, 0.66, -0.47));                       // baki penampung
  const led = jala(kotakG(0.22, 0.08, 0.02), bahan.pijar(0x2aa874, 1.2), 0.28, 0.92, -0.34, false); g.add(led);
  const kertas = jala(kotakG(0.3, 0.005, 0.4), bahan.standar(0xf7f7f2, { roughness: 0.8 }), 0, 0.69, -0.2, false);
  kertas.visible = false; g.add(kertas);
  g.userData = { led, kertas };
  return g;
}
/** Rak server: rangka, pintu berlubang (tekstur), lampu LED di luar (InstancedMesh di sim.js). */
export function rakServer() {
  const g = new THREE.Group();
  g.add(jala(kotakG(1, 2.2, 0.9), bahan.standar(0x10141c, { roughness: 0.5, metalness: 0.4 }), 0, 1.1, 0));
  // Pintu berengsel di sisi kiri (poros di x = -0,48): bisa diayun terbuka oleh sim.js.
  const engsel = new THREE.Group(); engsel.position.set(-0.48, 0, 0.48); g.add(engsel);
  const pintu = jala(kotakG(0.96, 2.12, 0.02), bahan.tekstur(teksturRak(), { metalness: 0.5, roughness: 0.45 }), 0.48, 1.1, 0);
  engsel.add(pintu); g.userData.pintu = engsel;
  g.add(jala(kotakG(1.02, 0.05, 0.92), bahan.logam(0x2a3140), 0, 2.22, 0));
  return g;
}
/** Brankas Bukti: badan berongga, rak dalam, lampu dalam, pintu baja berengsel kiri (bisa diayun sim.js).
 *  opsi.isi: tampilkan wadah paket bukti di rak (diatur sim.js sesuai keadaan bukti). */
export function brankas(opsi = {}) {
  const g = new THREE.Group(), baja = bahan.logam(0x4c4f55, 0.45), gelap = bahan.logam(0x2a2c30, 0.4), dalam = bahan.standar(0x10151f, { roughness: 0.75 });
  g.add(jala(kotakG(1.3, 2.1, 0.14), baja, 0, 1.05, -0.43));                         // belakang
  g.add(jala(kotakG(0.12, 2.1, 0.86), baja, -0.59, 1.05, 0.07));                     // samping kiri
  g.add(jala(kotakG(0.12, 2.1, 0.86), baja, 0.59, 1.05, 0.07));                      // samping kanan
  g.add(jala(kotakG(1.06, 0.12, 0.86), baja, 0, 2.04, 0.07));                        // atap
  g.add(jala(kotakG(1.06, 0.14, 0.86), baja, 0, 0.07, 0.07));                        // alas
  g.add(jala(kotakG(1.04, 1.84, 0.02), dalam, 0, 1.05, -0.35, false));               // lapisan dalam
  g.add(jala(kotakG(1.04, 0.04, 0.74), bahan.logam(0x374151, 0.5), 0, 1.0, 0.05));   // rak dalam
  const lampuDalam = jala(kotakG(0.7, 0.03, 0.04), bahan.pijar(0x38bdf8, 0.15), 0, 1.93, 0.1, false); g.add(lampuDalam);
  const isi = kotakBuktiForensik(); isi.position.set(0, 1.14, 0.08); isi.visible = opsi.isi !== false; g.add(isi);
  const pintu = new THREE.Group(); pintu.position.set(-0.55, 0, 0.5); g.add(pintu);  // poros engsel di tepi kiri depan
  pintu.add(jala(kotakG(1.1, 1.85, 0.06), bahan.logam(0x5c6068, 0.4), 0.55, 1.05, 0));
  const roda = new THREE.Group(); roda.position.set(0.4, 1.15, 0.06); pintu.add(roda);
  const piringan = jala(silinder(0.18, 0.18, 0.06, 24), gelap, 0, 0, 0); piringan.rotation.x = Math.PI / 2; roda.add(piringan);
  for (let i = 0; i < 4; i++) { const j = jala(kotakG(0.03, 0.42, 0.03), gelap, 0, 0, 0.03); j.rotation.z = (i / 4) * Math.PI; roda.add(j); }
  const gagang = jala(kotakG(0.06, 0.35, 0.06), bahan.logam(0xb8bec8, 0.3), 0.93, 1.05, 0.08); pintu.add(gagang);
  pintu.add(jala(kotakG(0.5, 0.14, 0.01), bahan.standar(0xd8c27a), 0.55, 1.75, 0.035)); // pelat label
  const led = jala(kotakG(0.08, 0.04, 0.02), bahan.pijar(0xff3344, 1.4), 0.85, 1.45, 0.04, false); pintu.add(led);
  g.userData = { pintu, roda, gagang, led, lampuDalam, isi };
  return g;
}
/** Pena untuk tanda tangan. */
export function pena() {
  const g = new THREE.Group();
  const b = jala(silinder(0.008, 0.008, 0.14, 8), bahan.standar(0x1e3a8a), 0, 0, 0, false); g.add(b);
  const u = jala(silinder(0.002, 0.008, 0.02, 8), bahan.logam(0xc0c6d0), 0, -0.08, 0, false); g.add(u);
  return g;
}
/** Kotak sakelar terkelola di dinding: deret port, kabel turun ke lantai. */
export function sakelarDinding() {
  const g = new THREE.Group();
  g.add(jala(kotakG(1.6, 1.2, 0.3), bahan.standar(0x22304a, { metalness: 0.4, roughness: 0.5 }), 0, 1.4, 0));
  g.add(jala(kotakG(1.4, 0.24, 0.02), bahan.standar(0x0b0f16), 0, 1.55, -0.16));
  const port = new THREE.InstancedMesh(kotakG(0.06, 0.05, 0.01), bahan.pijar(0x3ee08f, 1.2), 24);
  const m = new THREE.Matrix4(); for (let i = 0; i < 24; i++) { m.setPosition(-0.62 + (i % 12) * 0.112, 1.6 - Math.floor(i / 12) * 0.1, -0.172); port.setMatrixAt(i, m); }
  g.add(port);
  const warnaKabel = [0x3a7bd5, 0xe0a03c, 0x3ee08f, 0xd94b5b];
  for (let i = 0; i < 4; i++) g.add(jala(silinder(0.02, 0.02, 1.0, 6), bahan.standar(warnaKabel[i]), -0.5 + i * 0.12, 0.5, -0.12));
  g.add(jala(kotakG(0.2, 0.2, 0.02), bahan.standar(0xe8b512), 0.55, 1.15, -0.16));   // tanda tegangan (tanpa teks)
  return g;
}
/** Genset OT: rangka dasar, bodi berkisi radiator, tangki silinder, knalpot, lampu indikator. Kipas di sim.js. */
export function genset() {
  const g = new THREE.Group();
  const bodi = bahan.standar(0x56661f, { roughness: 0.55, metalness: 0.3 }), gelap = bahan.logam(0x2a2d30, 0.5);
  g.add(jala(kotakG(4.3, 0.2, 2.4), gelap, 0, 0.1, 0));
  g.add(jala(kotakG(4, 1.7, 2.1), bodi, 0, 1.05, 0));
  const kisi = jala(kotakG(1.6, 1.4, 0.02), bahan.tekstur(teksturKisi(), { metalness: 0.4 }), 0, 1.05, -1.06); g.add(kisi);
  const tangki = jala(silinder(0.45, 0.45, 2.1, 24), bahan.logam(0x6f7a3a, 0.5), 0, 0.65, 1.55); tangki.rotation.z = Math.PI / 2; g.add(tangki);
  for (const x of [-0.8, 0.8]) g.add(jala(kotakG(0.12, 0.35, 0.9), gelap, x, 0.17, 1.55));
  const knalpot = jala(silinder(0.09, 0.09, 1.3), bahan.logam(0x3a3a3a, 0.6), 1.6, 2.4, 0.6); g.add(knalpot);
  g.add(jala(kotakG(0.7, 0.5, 0.25), bahan.standar(0x2e3b52), -1.5, 1.6, -1.12));
  const lampu = [0x3ee08f, 0xf2c14e, 0xff3344].map((c, i) => { const l = jala(silinder(0.05, 0.05, 0.05, 12), bahan.pijar(c, i === 0 ? 2 : 0.15), -1.68 + i * 0.17, 1.72, -1.26, false); l.rotation.x = Math.PI / 2; g.add(l); return l; });
  g.userData.lampu = lampu;
  return g;
}
export function mejaKayu(lebar = 3) {
  const g = new THREE.Group(), kayu = bahan.tekstur(teksturKayu(), { roughness: 0.6 });
  g.add(jala(kotakG(lebar, 0.08, 1.2), kayu, 0, 0.8, 0));
  g.add(jala(kotakG(lebar - 0.1, 0.72, 0.06), kayu, 0, 0.4, -0.55));
  for (const x of [-lebar / 2 + 0.06, lebar / 2 - 0.06]) g.add(jala(kotakG(0.08, 0.76, 1.1), kayu, x, 0.38, 0));
  g.add(jala(kotakG(0.32, 0.02, 0.24), bahan.standar(0xf3f1ea), 0.4, 0.85, 0.1));
  g.add(jala(silinder(0.04, 0.05, 0.12, 12), bahan.standar(0x1d2533), -0.7, 0.9, 0.2));
  return g;
}
export function lemariBuku() {
  const g = new THREE.Group(), kayu = bahan.tekstur(teksturKayu());
  g.add(jala(kotakG(1.6, 2.1, 0.4), kayu, 0, 1.05, 0));
  for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) {
    const tinggi = 0.28 + Math.random() * 0.12;
    g.add(jala(kotakG(0.12, tinggi, 0.28), bahan.standar(new THREE.Color().setHSL(Math.random(), 0.25, 0.25 + Math.random() * 0.15)), -0.62 + i * 0.155, 0.2 + r * 0.5 + tinggi / 2, 0.05));
  }
  return g;
}
export function tanaman() {
  const g = new THREE.Group();
  g.add(jala(silinder(0.22, 0.17, 0.4, 16), bahan.standar(0x8a5a3c), 0, 0.2, 0));
  const daun = bahan.standar(0x2f6b3a, { roughness: 0.9 });
  for (let i = 0; i < 7; i++) { const d = jala(new THREE.SphereGeometry(0.22, 10, 8), daun, Math.sin(i) * 0.15, 0.6 + (i % 3) * 0.15, Math.cos(i * 1.7) * 0.15); d.scale.y = 1.4; g.add(d); }
  return g;
}
/** Kendaraan dinas polos (tanpa tulisan atau lambang). */
export function kendaraan() {
  const g = new THREE.Group(), cat = bahan.standar(0x2f4f7a, { roughness: 0.4, metalness: 0.5 }), kaca = new THREE.MeshStandardMaterial({ color: 0x0d1a26, roughness: 0.1, metalness: 0.9 });
  g.add(jala(kotakG(4.5, 1.5, 2.1), cat, 0, 1.2, 0));
  g.add(jala(kotakG(1.5, 1.1, 2.0), cat, 2.85, 0.95, 0));
  g.add(jala(kotakG(0.04, 0.55, 1.8), kaca, 3.61, 1.2, 0));
  for (const z of [-1.06, 1.06]) g.add(jala(kotakG(1.1, 0.5, 0.02), kaca, 2.85, 1.2, z));
  const roda = bahan.standar(0x111111, { roughness: 0.9 });
  for (const [x, z] of [[-1.3, -1.05], [-1.3, 1.05], [2.6, -1.05], [2.6, 1.05]]) { const r = jala(silinder(0.42, 0.42, 0.3, 20), roda, x, 0.42, z); r.rotation.x = Math.PI / 2; g.add(r); }
  g.add(jala(kotakG(0.05, 0.12, 0.4), bahan.pijar(0xfff1c0, 1.2), 3.6, 0.85, 0.7, false), jala(kotakG(0.05, 0.12, 0.4), bahan.pijar(0xfff1c0, 1.2), 3.6, 0.85, -0.7, false));
  return g;
}
/** Lampu putar peringatan di atas pintu: menyala merah saat KRITIS. */
export function lampuPutar() {
  const g = new THREE.Group();
  g.add(jala(silinder(0.12, 0.14, 0.06, 16), bahan.logam(0x30343a), 0, 0, 0));
  const kubah = jala(new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x3a0a0e, emissive: 0xff2233, emissiveIntensity: 0, roughness: 0.3 }), 0, 0.03, 0, false);
  g.add(kubah); g.userData.kubah = kubah;
  return g;
}
/** Lampu langit-langit panel: tidak ada plafon (kamera dari atas), jadi panel melayang di dekat puncak dinding. */
export function panelLampu(warna) {
  return jala(kotakG(1.4, 0.04, 0.4), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: warna, emissiveIntensity: 1.2 }), 0, 0, 0, false);
}
/** Lantai bergaris peringatan (persegi panjang bingkai). */
export function bingkaiPeringatan(w, d, tebal = 0.18) {
  const g = new THREE.Group(), tex = teksturPeringatan(), mat = (panjang) => { const t = tex.clone(); t.repeat.set(panjang / 1.2, 1); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }); };
  const pita = (pj, x, z, putar) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(pj, tebal), mat(pj)); m.rotation.x = -Math.PI / 2; m.rotation.z = putar ? Math.PI / 2 : 0; m.position.set(x, 0.02, z); m.receiveShadow = true; g.add(m); };
  pita(w, 0, -d / 2, false); pita(w, 0, d / 2, false); pita(d, -w / 2, 0, true); pita(d, w / 2, 0, true);
  return g;
}

/** Isi rak jaringan: deret perangkat 1U dengan port berpendar; satu bahan port dipakai bersama agar warnanya bisa diubah serentak. */
export function isiRakJaringan(bahanPort) {
  const g = new THREE.Group(), badan = bahan.standar(0x1c222c, { metalness: 0.5, roughness: 0.4 });
  const port = new THREE.InstancedMesh(kotakG(0.035, 0.02, 0.01), bahanPort, 6 * 16);
  const m = new THREE.Matrix4(); let n = 0;
  for (let i = 0; i < 6; i++) {
    const y = 0.45 + i * 0.28;
    g.add(jala(kotakG(0.86, 0.09, 0.02), badan, 0, y, 0.452, false));                  // muka perangkat tepat di depan rangka
    for (let k = 0; k < 16; k++) { m.setPosition(-0.36 + k * 0.048, y, 0.464); port.setMatrixAt(n++, m); }
  }
  g.add(port);
  return g;
}
/** Koper/wadah barang bukti forensik bersegel merah (untuk kurir & meja verifikasi). */
export function kotakBuktiForensik() {
  const g = new THREE.Group();
  const badan = bahan.logam(0x273449, 0.4);
  const pitaSegel = bahan.pijar(0xff2a3c, 1.1);
  const pegangan = bahan.logam(0x9aa3b2, 0.35);
  g.add(jala(kotakG(0.36, 0.24, 0.14), badan, 0, 0, 0));
  g.add(jala(kotakG(0.38, 0.04, 0.15), pitaSegel, 0, 0.02, 0, false));
  g.add(jala(kotakG(0.14, 0.04, 0.04), pegangan, 0, 0.14, 0));
  return g;
}

/** Ranjang pasien ICU/rawat inap beserta bantal, selimut, dan pasien terbaring. */
export function ranjangPasien(warnaSelimut = 0x3b82f6) {
  const g = new THREE.Group();
  const rangka = bahan.logam(0xb8c2d0, 0.45);
  const kasur = bahan.standar(0xf1f5f9, { roughness: 0.7 });
  const selimut = bahan.standar(warnaSelimut, { roughness: 0.8 });
  const kulit = bahan.standar(0xf2c94c, { roughness: 0.4 });
  g.add(jala(kotakG(2.0, 0.12, 0.92), rangka, 0, 0.48, 0));
  for (const [x, z] of [[-0.9, -0.4], [0.9, -0.4], [-0.9, 0.4], [0.9, 0.4]]) {
    g.add(jala(silinder(0.035, 0.035, 0.48, 8), rangka, x, 0.24, z));
  }
  g.add(jala(kotakG(0.06, 0.55, 0.92), rangka, -0.98, 0.75, 0));
  g.add(jala(kotakG(1.9, 0.14, 0.84), kasur, 0, 0.6, 0));
  g.add(jala(kotakG(0.34, 0.1, 0.52), kasur, -0.68, 0.71, 0));
  // Kepala & tubuh pasien di bawah selimut (dada dapat dianimasikan naik-turun)
  const kepala = jala(silinder(0.14, 0.14, 0.24, 16), kulit, -0.66, 0.82, 0);
  kepala.rotation.z = Math.PI / 2;
  g.add(kepala);
  const dada = jala(kotakG(1.15, 0.22, 0.64), selimut, 0.12, 0.76, 0);
  g.add(dada);
  g.userData.dada = dada;
  return g;
}

/** Mesin ventilator & anestesi medis dengan bellows silinder bergerak dan indikator daya. */
export function mesinVentilator() {
  const g = new THREE.Group();
  const bodi = bahan.standar(0xd8e0ea, { roughness: 0.5 });
  const layar = new THREE.MeshStandardMaterial({ color: 0x071a26, emissive: 0x38bdf8, emissiveIntensity: 0.9 });
  const bellowsMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.85 });
  const led = bahan.pijar(0x3ee08f, 1.6);
  g.add(jala(kotakG(0.56, 1.05, 0.52), bodi, 0, 0.525, 0));
  const mLayar = jala(kotakG(0.38, 0.28, 0.04), layar, 0, 1.24, 0.16, false);
  mLayar.rotation.x = -0.25;
  g.add(mLayar);
  const bellows = jala(silinder(0.11, 0.11, 0.28, 16), bellowsMat, -0.14, 1.18, -0.08, false);
  g.add(bellows);
  const lampu = jala(silinder(0.035, 0.035, 0.04, 12), led, 0.18, 1.4, 0.12, false);
  g.add(lampu);
  g.userData = { bellows, layar, led };
  return g;
}

/** Tiang pembatas antrian (stanchion) dengan sabuk pembatas. */
export function tiangAntrian(panjangSabuk = 0, sudutSabuk = 0) {
  const g = new THREE.Group();
  const logam = bahan.logam(0xcbd5e1, 0.3);
  g.add(jala(silinder(0.14, 0.16, 0.04, 16), logam, 0, 0.02, 0));
  g.add(jala(silinder(0.025, 0.025, 0.88, 12), logam, 0, 0.46, 0));
  if (panjangSabuk > 0) {
    const sabuk = jala(kotakG(panjangSabuk, 0.05, 0.015), bahan.standar(0x0284c7, { roughness: 0.6 }), 0, 0.82, 0, false);
    sabuk.position.set(Math.cos(sudutSabuk) * (panjangSabuk / 2), 0.82, Math.sin(sudutSabuk) * (panjangSabuk / 2));
    sabuk.rotation.y = -sudutSabuk;
    g.add(sabuk);
  }
  return g;
}

/** Bangku tunggu ruang pendaftaran RS. */
export function bangkuTunggu(panjang = 1.5) {
  const g = new THREE.Group();
  const rangka = bahan.logam(0x334155, 0.45);
  const dudukan = bahan.standar(0x1e6091, { roughness: 0.65 });
  g.add(jala(kotakG(0.46, 0.06, panjang), dudukan, 0, 0.44, 0));
  g.add(jala(kotakG(0.06, 0.42, panjang), dudukan, 0.2, 0.66, 0));
  for (const z of [-panjang / 2 + 0.12, panjang / 2 - 0.12]) {
    g.add(jala(kotakG(0.42, 0.42, 0.05), rangka, 0, 0.21, z));
  }
  return g;
}

/** Menara antena taktis VSAT & link radio luar ruang. */
export function menaraAntena() {
  const g = new THREE.Group();
  const baja = bahan.logam(0x94a3b8, 0.45);
  const putih = bahan.standar(0xe2e8f0, { roughness: 0.5 });
  for (const [x, z] of [[-0.35, -0.35], [0.35, -0.35], [-0.35, 0.35], [0.35, 0.35]]) {
    g.add(jala(silinder(0.03, 0.045, 4.4, 8), baja, x, 2.2, z));
  }
  for (let y = 0.8; y <= 4.0; y += 0.8) {
    g.add(jala(kotakG(0.76, 0.04, 0.76), baja, 0, y, 0, false));
  }
  const dish = jala(new THREE.SphereGeometry(0.55, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), putih, 0.35, 3.8, 0.2);
  dish.rotation.set(0.6, 0.4, -0.5);
  g.add(dish);
  const suar = jala(new THREE.SphereGeometry(0.09, 12, 10), bahan.pijar(0x3ee08f, 1.8), 0, 4.55, 0, false);
  g.add(suar);
  g.userData.suar = suar;
  return g;
}

/** Kamera CCTV IP dinding/plafon dengan LED status perekaman. */
export function kameraCCTV() {
  const g = new THREE.Group();
  const bodi = bahan.standar(0xe2e8f0, { roughness: 0.4 });
  const lensa = bahan.standar(0x0f172a, { metalness: 0.8, roughness: 0.2 });
  const led = bahan.pijar(0x3ee08f, 1.6);
  g.add(jala(kotakG(0.08, 0.14, 0.08), bahan.logam(0x475569), 0, 0.06, -0.1, false));
  const kepala = new THREE.Group();
  kepala.add(jala(kotakG(0.14, 0.12, 0.28), bodi, 0, 0, 0.04, false));
  const mLensa = jala(silinder(0.045, 0.045, 0.05, 14), lensa, 0, 0, 0.19, false);
  mLensa.rotation.x = Math.PI / 2;
  kepala.add(mLensa);
  kepala.add(jala(new THREE.SphereGeometry(0.018, 8, 8), led, 0.045, 0.035, 0.18, false));
  g.add(kepala);
  g.userData = { kepala, led };
  return g;
}

/** Panel kontrol akses biometrik / RFID di samping pintu ruangan kritis. */
export function panelAksesPintu() {
  const g = new THREE.Group();
  const casing = bahan.standar(0x1e293b, { roughness: 0.4 });
  const led = bahan.pijar(0x3ee08f, 1.5);
  g.add(jala(kotakG(0.16, 0.26, 0.05), casing, 0, 0, 0, false));
  g.add(jala(kotakG(0.11, 0.03, 0.01), led, 0, 0.08, 0.028, false));
  g.userData.led = led;
  return g;
}
/** Laptop forensik: alas, papan ketik, layar berengsel menghadap +z lokal; layar diisi tekstur terminal. */
export function laptopForensik(petaLayar) {
  const g = new THREE.Group(), badan = bahan.standar(0x2b303a, { roughness: 0.45 }), gelap = bahan.standar(0x0f1218);
  g.add(jala(kotakG(0.38, 0.022, 0.26), badan, 0, 0.011, 0));
  g.add(jala(kotakG(0.32, 0.004, 0.12), gelap, 0, 0.024, 0.03, false));
  const engsel = new THREE.Group(); engsel.position.set(0, 0.022, -0.125); engsel.rotation.x = -0.28; g.add(engsel);
  engsel.add(jala(kotakG(0.38, 0.25, 0.012), badan, 0, 0.125, 0));
  const layar = new THREE.Mesh(new THREE.PlaneGeometry(0.35, 0.22), new THREE.MeshBasicMaterial({ map: petaLayar, toneMapped: false }));
  layar.position.set(0, 0.125, 0.007); engsel.add(layar);
  g.userData = { layar };
  return g;
}
/** Pemblokir tulis perangkat keras: kotak kecil dengan LED DAYA dan LED RO (baca saja). */
export function pemblokirTulis() {
  const g = new THREE.Group();
  g.add(jala(kotakG(0.16, 0.045, 0.11), bahan.standar(0x1b2533, { roughness: 0.4 }), 0, 0.0225, 0));
  const ledDaya = bahan.pijar(0x0a140e, 1.6), ledRO = bahan.pijar(0x0a140e, 1.6);
  g.add(jala(kotakG(0.02, 0.012, 0.012), ledDaya, -0.045, 0.047, 0.05, false));
  g.add(jala(kotakG(0.02, 0.012, 0.012), ledRO, -0.012, 0.047, 0.05, false));
  g.add(jala(kotakG(0.09, 0.002, 0.035), bahan.pijar(0x38bdf8, 0.35), 0.03, 0.046, -0.015, false));
  g.userData = { ledDaya, ledRO };
  return g;
}
/** Flashdisk bukti bersegel merah. */
export function flashdiskBukti() {
  const g = new THREE.Group();
  g.add(jala(kotakG(0.07, 0.016, 0.026), bahan.standar(0xd0202a, { roughness: 0.4 }), 0, 0, 0, false));
  g.add(jala(kotakG(0.02, 0.01, 0.016), bahan.logam(0xc0c6d0), 0.045, 0, 0, false));
  return g;
}
/** Tiang CCTV jalan. */
export function tiangCCTV(tinggi = 3.3) {
  const g = new THREE.Group();
  g.add(jala(silinder(0.06, 0.08, tinggi, 10), bahan.logam(0x5d6676), 0, tinggi / 2, 0));
  g.add(jala(kotakG(0.3, 0.3, 0.3), bahan.standar(0x2a3242), 0, 0.15, 0));
  return g;
}
