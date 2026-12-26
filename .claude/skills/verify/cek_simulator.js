#!/usr/bin/env node
// SPDX-License-Identifier: GPL-3.0-only
// 1) Menguji aturan urutan di mesin.js (bukti dulu, tahan, hak akses, bukti diubah).
// 2) Menjalankan Demo Otomatis di peramban sampai bukti tersegel.
// Dari akar repo:  node .claude/skills/verify/cek_simulator.js [folder-tangkapan-layar]
const { spawn } = require('child_process');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const AKAR = path.resolve(__dirname, '../../..');
const KELUAR = path.resolve(process.argv[2] || fs.mkdtempSync(path.join(os.tmpdir(), 'sim-ui-')));
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const portBebas = () => new Promise((ok) => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); });
});

async function ujiDoktrin() {
  const { MesinPeragaan } = await import(pathToFileURL(path.join(AKAR, 'simulator', 'mesin.js')));
  const tolak = async (kode, nama, janji) => {
    try { await janji; } catch (e) {
      if (e.status === kode) return console.log(`  ok  ${nama} → ${kode}`);
      throw new Error(`${nama}: harusnya ${kode}, dapat ${e.status}: ${e.message}`);
    }
    throw new Error(`${nama}: harusnya ditolak ${kode}, ternyata DITERIMA`);
  };
  const lid = 'listrik';
  const picu = { layanan_id: lid, skenario: 'sabotase_ot' };
  const pengamat = new MesinPeragaan('pengamat'); await pengamat.siapkan();
  await tolak(403, 'Pengamat memicu insiden', pengamat.panggil('POST', '/api/simulasi', picu));

  const m = new MesinPeragaan('operator'); await m.siapkan();
  await m.panggil('POST', '/api/simulasi', picu);
  const token = async () => (await m.panggil('POST', '/api/tahan', { layanan_id: lid })).token;
  const isolasi = (tahan) => m.panggil('POST', '/api/soar/jalankan', { layanan_id: lid, aksi: 'isolasi', tahan });

  await tolak(428, 'isolasi tanpa tahan', isolasi(undefined));
  await tolak(428, 'tombol dilepas terlalu cepat', isolasi(await token()));
  let t = await token(); await tidur(650);
  await tolak(409, 'centang pemutus tanpa bukti', m.panggil('POST', '/api/playbook/langkah', { layanan_id: lid, indeks: 1, selesai: true, tahan: t }));
  t = await token(); await tidur(650);
  await isolasi(t);
  if (!(await m.panggil('GET', '/api/bukti')).entri.length) throw new Error('isolasi berjalan tanpa bukti');
  console.log('  ok  tahan penuh: bukti disegel lalu jalur diputus');

  await m.panggil('POST', '/api/playbook/langkah', { layanan_id: lid, indeks: 4, selesai: true });
  m.ubahBukti();
  await tolak(409, 'pulihkan dengan bukti yang diubah satu bita', m.panggil('POST', '/api/soar/jalankan', { layanan_id: lid, aksi: 'pulihkan' }));

  if (!(await m.verifikasiAudit()).utuh) throw new Error('rantai audit tidak utuh padahal tidak diubah');
  m.ubahLog();
  if ((await m.verifikasiAudit()).utuh) throw new Error('log audit diubah tetapi tidak ketahuan');
  console.log('  ok  perubahan log audit ketahuan');
}

async function ujiTampilan() {
  fs.mkdirSync(KELUAR, { recursive: true });
  const port = await portBebas();
  const alamat = `http://127.0.0.1:${port}`;
  const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { cwd: AKAR, stdio: 'ignore' });
  let peramban;
  try {
    for (let i = 0; i < 40 && !(await fetch(`${alamat}/simulator/`).then((r) => r.ok).catch(() => false)); i++) await tidur(250);
    peramban = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
    const hal = await peramban.newPage({ viewport: { width: 1440, height: 900 } });
    const galat = [];
    hal.on('pageerror', (e) => galat.push(`pageerror: ${e.message}`));
    hal.on('console', (m) => {
      // /api/health sengaja dicari simulator; 404 di sini berarti Mode Mandiri.
      if (m.type() === 'error' && !m.location().url.endsWith('/api/health')) galat.push(`console: ${m.text()} ${m.location().url}`);
    });
    hal.on('request', (r) => { if (!/^(data:|blob:)/.test(r.url()) && !r.url().startsWith(alamat)) galat.push(`keluar jaringan: ${r.url()}`); });
    await hal.goto(`${alamat}/simulator/`);
    await hal.check('input[name=mode][value=mandiri]');
    await hal.check('input[name=simulasi][value=demo]');
    await hal.click('#form-masuk button[type=submit]');
    await hal.waitForSelector('#demo-hud:not([hidden])', { timeout: 30000 });
    await hal.waitForFunction(() => document.querySelector('#status-bukti')?.textContent.includes('BB-'), null, { timeout: 180000 });
    await tidur(1500);
    await hal.screenshot({ path: path.join(KELUAR, 'bukti-tersegel.png') });
    console.log(`  ok  demo sampai: ${(await hal.textContent('#status-bukti')).trim()}`);
    console.log(`tangkapan layar: ${KELUAR}`);
    if (galat.length) throw new Error(`ada galat di peramban:\n  ${galat.join('\n  ')}`);
  } finally {
    if (peramban) await peramban.close();
    server.kill();
  }
}

(async () => {
  console.log('1) aturan urutan (mesin.js)'); await ujiDoktrin();
  console.log('2) demo di peramban'); await ujiTampilan();
  console.log('LULUS');
})().catch((e) => { console.error(`GAGAL: ${e.message}`); process.exitCode = 1; });
