# AGENTS.md

Panduan untuk agen AI dan pengembang yang mengubah repo ini.

**OTW! Terjang Banjir** adalah game arcade santai di browser: pilih misi, warga, dan kendaraan, lalu terobos banjir sampai ke tujuan. Tiap misi satu jalan Jakarta yang pernah banjir, satu tujuan, dan banyak cabang. Dimainkan sendiri, dan sampai tiga orang lain bisa bergabung kapan saja, juga di tengah jalan. Klien Canvas 2D, server Node.js + Colyseus, simulasi resmi di server.

## Baca dulu

| Berkas | Isi |
|---|---|
| `docs/gameplay.md` | Satu-satunya dokumen permainan: cara main, aturan, rute, batasan pemilik proyek, dan kejadian nyata beserta sumbernya. Kalimat fakta di game hanya boleh dari bagian 11 |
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
npm run model        # membangun ulang art/models/ lewat Blender, hanya setelah art/ berubah. Sesudahnya potret ulang di dev/foto.html
npm run loadtest -w server -- 10 20   # 10 ruang, 20 detik
```

Node.js 22.13 atau lebih baru. Satu berkas tes: `npm test -w server -- test/rules.test.ts`.
Satu pemain sudah bisa berangkat, dan siapa pun boleh memulai. Jangan menambah syarat jumlah pemain, tombol siap, atau menutup ruang saat bermain.

## Struktur

```text
shared/   Aturan murni. ride.ts = kendaraan, map.ts = rute aktif dan air, rute/ = data tiap misi, config.ts = angka, score.ts = nilai. Tanpa dependensi npm.
server/   Colyseus. sim/Simulation.ts = seluruh permainan, ArmadaRoom.ts = jaringan, api.ts = REST.
client/   Canvas 2D. jalan/ = adegan, ui/ = DOM, game.ts = loop dan prediksi, gambar/ = potret model dan tekstur.
art/      Model 3D, skrip Blender, dan studio potret (Three.js). Tidak ikut dibangun.
```

## Cara main, singkat

Tiap pemain selalu di kendaraannya sendiri. Gasnya otomatis, pemain hanya membelok dan mengerem. Tombol rem yang sama menghidupkan mesin sendiri atau teman. Satu takaran Basah, penuh berarti mogok. Titipan diambil dengan melewatinya. Tidak ada lompatan. Jalan bercabang, dan semua cabang bisa dilewati semua kendaraan. Pemilik proyek minta **simpel dan sesuai kenyataan**: jangan menambah alat, uang, meter kedua, atau tombol baru tanpa diminta. Tidak boleh ada keadaan buntu.

## Aturan yang tidak boleh dilanggar

1. **Server yang memutuskan.** Klien mengirim input dan permintaan, bukan posisi atau hasil. Setiap pesan baru butuh skema zod di `ArmadaRoom.ts` dan tes untuk isian yang salah.
2. **Posisi lubang tidak bocor.** Hanya yang dalam `HOLES.sight` meter, lewat `StateView`, dan seed tidak pernah dikirim. Jangan menambahkannya ke log klien, pesan, atau `/config`.
3. **Aturan yang dipakai server dan klien ditaruh di `shared/`**, bukan disalin. Klien memprediksi dengan `stepRide` yang sama persis.
4. **Semua angka gameplay ada di `shared/config.ts`.** Angka kendaraan ada di `VEHICLES`, data jalan ada di `shared/rute/`.
5. **Teks dari pemain ditulis dengan `textContent`**, tidak pernah `innerHTML`.
6. **Tidak ada merek, logo instansi, atau tokoh nyata** di model, papan nama, maupun teks. Nama jalan, underpass, halte, dan flyover memakai nama asli dari `docs/gameplay.md`. Nama usaha, warga, dan nomor RT karangan. Jangan menampilkan apa pun seolah info banjir hari ini.
7. **Tidak ada permintaan ke server pihak ketiga** dari klien. Font dan aset disimpan di repo dan dicatat di `ASSETS.md`.
8. **Korban banjir bukan bahan lelucon.** Humor datang dari situasi.

## Kesepakatan kode

- TypeScript strict, modul ESM, impor lokal dengan akhiran `.ts`.
- Komentar dan teks tampilan berbahasa Indonesia. Komentar hanya untuk alasan yang tidak terlihat dari kodenya.
- Teks tampilan: kalimat pendek sehari-hari, menyebut tindakan yang terjadi. Tanpa em dash dan tanpa emoji.
- Fitur ditulis di sumbernya. Jangan meninggalkan skrip penambal atau berkas percobaan di repo.
- Dependensi baru hanya jika benar-benar perlu, dan dibicarakan dulu.

## Koordinat

`s` = jarak sepanjang rute, `d` = ke kanan dari as jalan utama. Cabang memakai `s` dan `d` yang sama di `d` yang jauh. `ruas` 0 = jalan utama, 1 dan seterusnya = cabang. Air pada menit 0 ada di `y = 0`, jadi tinggi tanah = `-baseDepth(s, d)`.
Depan = `(sin yaw, cos yaw)`. Model menghadap `+z`, dan `+x` lokal adalah **kiri**. Belok kanan mengurangi yaw.

Isi `shared/map.ts` (`RUTE`, `FINISH_S`, `SECTORS`, `CABANG`, dan lainnya) berganti saat `pakaiRute` memasang misi lain. Baca langsung saat dipakai, jangan disalin ke konstanta modul.

**Misi baru:** satu berkas di `shared/rute/`, daftarkan di `rute/index.ts` dan `MisiId`, rupanya di `client/jalan/rupa.ts`, kejadiannya di `client/ui/cerita.ts`, letaknya di `client/ui/map-data.ts`, dan sumbernya di `docs/gameplay.md` bagian 11. `server/test/rute.test.ts` memeriksa semua rute dan cabang.

## Tampilan

- Adegan digambar di Canvas 2D oleh `client/jalan/`. `Kamera` memproyeksikan titik dunia, `Benda` menggambar bangunan dan perabot jalan, `isi.ts` menggambar yang bergerak. Jangan memakai WebGL atau Three.js di `client/`.
- Satu frame paling lama 8 ms di laptop. Ukur di `dev/jalan.html?s=640&diam=1`, angkanya ada di kiri bawah. Tambahkan `&misi=kemang&cabang=2` untuk melihat misi dan cabang lain.
- Rambu di tepi jalan disusun `client/jalan/rambu.ts` dari data rute. Rambu Mampang diletakkan satu per satu di daftar `MAMPANG`, dan nama jalan di papan ada di `client/jalan/rupa.ts`. Bentuknya umum, tanpa lambang instansi.
- Orang, mobil, dan motor dibentuk di `art/`, dihaluskan di Blender, lalu dipotret lewat `dev/foto.html`. Jangan mengedit berkas di `art/models/` dan `client/gambar/tokoh/` dengan tangan.
- Pemain memakai ponco sesuai warnanya, karena sepanjang permainan hujan.
- Menu, HUD, dan hasil mengikuti `DESIGN.md`. Kuning hanya untuk yang sedang dipilih dan tombol utama.
- Orang di trotoar hanya hiasan. Mobil macet adalah rintangan sungguhan dari `OBSTACLES` dan selalu menyisakan celah selebar mobil.
- Wajib: kontras WCAG AA, target sentuh 44 px, bisa dipakai dengan papan ketik, `prefers-reduced-motion`, dan bahaya selalu disertai kata.

## Sebelum selesai

1. `npm run typecheck` dan `npm test` lolos.
2. Perubahan tampilan dibuka di browser pada lebar 1280 px dan 390 px, konsol tanpa galat.
3. Laporkan apa yang tidak sempat diperiksa. Yang belum pernah diuji: beban di STB, latensi 100 ms (MP-3), dan suara antarjaringan (MP-8).

## Git

Pesan commit berbahasa Inggris dengan format Conventional Commits (`type(scope): description`). Tanpa baris `Co-Authored-By` atau atribusi AI. Commit dan push hanya jika diminta.
