# Simulator · Rancangan

Situs statis: HTML, modul ES, CSS, dan three.js yang disertakan di `simulator/vendor/`.

```mermaid
flowchart LR
  U(["Operator"]) --> S["sim.js<br/>dunia 3D, alur, antarmuka"]
  S -->|"Mode Mandiri"| M["mesin.js<br/>meniru loket server"]
  S -->|"Mode Server (asal yang sama)"| V[("Nusantara Shield")]
  M --> K["WebCrypto<br/>SHA-256, HMAC"]
  S --> A["aset.js<br/>tekstur dan properti prosedural"]
  S --> B["suara.js<br/>bunyi sintetis"]
```

| Berkas | Tanggung jawab |
|---|---|
| `simulator/index.html`, `sim.css` | Kerangka dan gaya |
| `simulator/sim.js` | Permainan, HUD, dan satu fungsi `api()` yang memilih mesin atau server |
| `simulator/mesin.js` | Aturan urutan, segel SHA-256, audit HMAC berantai |
| `simulator/aset.js` | Aset 3D tanpa berkas gambar atau model luar |
| `simulator/suara.js` | Web Audio tanpa berkas audio |

## Aturan rancangan

1. Perubahan aturan di server disalin ke `mesin.js`, termasuk teks penolakannya.
2. Semua perintah ke "server" lewat `api()`, supaya kedua mode tidak bercabang di tempat lain.
3. Tidak ada informasi yang hanya disampaikan lewat bunyi.
4. Push ke `main` yang menyentuh `simulator/` langsung menerbitkan demo (`.github/workflows/demo.yml`).
