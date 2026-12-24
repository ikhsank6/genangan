# AGENTS.md

Panduan untuk agen AI dan pengembang yang mengubah repo ini.

**Banjir Jakarta: Survival Armada** adalah game arcade santai di browser: pilih warga, pilih kendaraan, terobos banjir sampai ke flyover. Dimainkan sendiri, dan sampai tiga orang lain bisa bergabung kapan saja, juga di tengah jalan. Klien Three.js, server Node.js + Colyseus, simulasi resmi di server.

## Baca dulu

| Berkas | Isi |
|---|---|
| `docs/PRD.md` | Aturan permainan, versi 0.6. Milik pemilik proyek, jangan diubah tanpa diminta |
| `docs/superpowers/plans/2026-12-24-survival-armada-p0.md` | Rencana awal dan catatan perubahannya. Kalau berbeda dengan PRD, PRD yang berlaku |
| `docs/riset-cerita.md` | Rute asli dan cerita warga beserta sumbernya. Kalimat fakta di game hanya boleh dari sini |
| `DESIGN.md` | Arah visual, warna, huruf, dan bahasa. Wajib sebelum menyentuh tampilan |
| `client/contracts.ts` | Batas antarmodul klien |

## Perintah

```bash
npm install          # satu node_modules di root (npm workspaces)
npm run dev          # klien http://localhost:5173, server game di 2567
npm run dev -- --lan # bisa dibuka dari HP di Wi-Fi yang sama
npm run typecheck    # root (klien + shared) dan server
npm test             # tes server, sekitar 15 detik
npm run build
npm run model        # membangun ulang client/models/ lewat Blender, hanya setelah art/ berubah
npm run loadtest -w server -- 10 20   # 10 ruang, 20 detik
```

Node.js 22.13 atau lebih baru. Satu berkas tes: `npm test -w server -- test/rules.test.ts`.
Satu pemain sudah bisa berangkat, dan siapa pun boleh memulai. Jangan menambah syarat jumlah pemain, tombol siap, atau menutup ruang saat bermain.

## Struktur

```text
shared/   Aturan murni. ride.ts = kendaraan, map.ts = rute dan air, config.ts = angka, score.ts = nilai. Tanpa dependensi npm.
server/   Colyseus. sim/Simulation.ts = seluruh permainan, ArmadaRoom.ts = jaringan, api.ts = REST.
client/   Three.js. world/ = adegan 3D, ui/ = DOM, game.ts = loop dan prediksi, models/ = hasil Blender.
art/      Bentuk dasar model dan skrip Blender. Tidak ikut dibangun.
```

## Cara main, singkat

Tiap pemain selalu di kendaraannya sendiri. Gas, belok, lompat, dan `E` untuk menghidupkan mesin sendiri atau teman. Satu bar Basah, penuh berarti mogok. Lubang menahan 1,4 detik. Titipan diambil dengan melewatinya. Pemilik proyek minta **simpel dan menyenangkan**: jangan menambah alat, uang, meter kedua, atau tombol baru tanpa diminta. Tidak boleh ada keadaan buntu.

## Aturan yang tidak boleh dilanggar

1. **Server yang memutuskan.** Klien mengirim input dan permintaan, bukan posisi atau hasil. Setiap pesan baru butuh skema zod di `ArmadaRoom.ts` dan tes untuk isian yang salah.
2. **Posisi lubang tidak bocor.** Hanya yang dalam `HOLES.sight` meter, lewat `StateView`, dan seed tidak pernah dikirim. Jangan menambahkannya ke log klien, pesan, atau `/config`.
3. **Aturan yang dipakai server dan klien ditaruh di `shared/`**, bukan disalin. Klien memprediksi dengan `stepRide` yang sama persis.
4. **Semua angka gameplay ada di `shared/config.ts`.** Angka kendaraan ada di `VEHICLES`.
5. **Teks dari pemain ditulis dengan `textContent`**, tidak pernah `innerHTML`.
6. **Tidak ada merek, logo instansi, atau tokoh nyata** di model, papan nama, maupun teks. Nama jalan, underpass, halte, dan flyover memakai nama asli dari `docs/riset-cerita.md`. Nama usaha, warga, dan nomor RT karangan. Jangan menampilkan apa pun seolah info banjir hari ini.
7. **Tidak ada permintaan ke server pihak ketiga** dari klien. Font dan aset disimpan di repo dan dicatat di `ASSETS.md`.
8. **Korban banjir bukan bahan lelucon.** Humor datang dari situasi.

## Kesepakatan kode

- TypeScript strict, modul ESM, impor lokal dengan akhiran `.ts`.
- Komentar dan teks tampilan berbahasa Indonesia. Komentar hanya untuk alasan yang tidak terlihat dari kodenya.
- Teks tampilan: kalimat pendek sehari-hari, menyebut tindakan yang terjadi. Tanpa em dash dan tanpa emoji.
- Fitur ditulis di sumbernya. Jangan meninggalkan skrip penambal atau berkas percobaan di repo.
- Dependensi baru hanya jika benar-benar perlu, dan dibicarakan dulu.

## Koordinat

`s` = jarak sepanjang rute, `d` = ke kanan dari as jalan. Air pada menit 0 ada di `y = 0`, jadi tinggi tanah = `-baseDepth(s, d)`.
Depan = `(sin yaw, cos yaw)`. Model menghadap `+z`, dan `+x` lokal adalah **kiri**. Belok kanan mengurangi yaw.

## Tampilan

- Adegan 3D memakai cel-shading: `toon()`, `outline`, dan `smoothNormals()` dari `client/world/toon.ts`. Jangan memakai `MeshStandardMaterial`.
- Bentuk dibuat dengan `Builder` dan digabung per potong rute. Anggarannya 150 draw call dan 300 ribu segitiga pada kualitas sedang.
- Orang, mobil, dan motor dibentuk di `art/`, dihaluskan di Blender, dan dimuat lewat `client/world/models.ts`. Jangan mengedit berkas di `client/models/` dengan tangan.
- Menu, lobi, HUD, dan hasil mengikuti `DESIGN.md`: satu susunan untuk semua layar, adegan 3D memenuhi layar, tokoh besar di kanan, satu nama raksasa miring, satu tombol kuning. Tanpa kartu di tengah layar. Kuning hanya untuk yang sedang dipilih dan tombol utama.
- Orang di jalan (`warga.ts`) hanya hiasan. Mobil macet adalah rintangan sungguhan dari `OBSTACLES` dan selalu menyisakan celah selebar mobil.
- Wajib: kontras WCAG AA, target sentuh 44 px, bisa dipakai dengan papan ketik, `prefers-reduced-motion`, dan bahaya selalu disertai kata.

## Sebelum selesai

1. `npm run typecheck` dan `npm test` lolos.
2. Perubahan tampilan dibuka di browser pada lebar 1280 px dan 390 px, konsol tanpa galat.
3. Laporkan apa yang tidak sempat diperiksa. Yang belum pernah diuji: beban di STB, latensi 100 ms (MP-3), dan suara antarjaringan (MP-8).

## Git

Pesan commit berbahasa Inggris dengan format Conventional Commits (`type(scope): description`). Tanpa baris `Co-Authored-By` atau atribusi AI. Commit dan push hanya jika diminta.
