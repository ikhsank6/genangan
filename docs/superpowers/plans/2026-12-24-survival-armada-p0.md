# Survival Armada P0: Rencana Implementasi

> **Untuk pelaksana:** dikerjakan langsung di sesi ini (superpowers:executing-plans). Langkah memakai kotak centang.

**Tujuan:** game untuk 1 sampai 4 pemain yang bisa dimainkan dari lobi sampai layar hasil, mencakup seluruh fitur P0 di PRD bagian 12.

**Arsitektur:** server Colyseus menjalankan `Simulation` murni (tanpa Colyseus) pada 30 Hz lalu menyalinnya ke state skema pada 20 Hz. Aturan air, mesin, tenaga, jalan kaki, dan kemudi adalah fungsi murni di `shared/`, dipakai server sebagai hasil resmi dan klien untuk prediksi.

**Teknologi:** Three.js 0.174, Vite 6, TypeScript 5.8 (sama dengan portal), Colyseus 0.18, Rapier 0.21, Zod 4, `node:sqlite`, Vitest.

**Spec:** [docs/PRD.md](../../PRD.md)

## Batasan global

- Root repo ini setara dengan `games/survival-armada-jakarta/` di PRD 7.3: `index.html`, `client/`, `shared/`, `server/`.
- `shared/` tidak boleh punya dependensi npm. `server/` punya `package.json` sendiri. Node ≥ 22.13.
- Semua angka gameplay ada di `shared/config.ts` dan bentuk rute di `shared/map.ts`.
- Seed dan posisi lubang tidak pernah dikirim ke klien sebelum terungkap atau dekat.
- Teks antarmuka berbahasa Indonesia. Tidak ada merek, instansi, atau tokoh nyata.
- Fitur P1 dan P2 tidak dikerjakan di sini.

## Keputusan yang tidak ditentukan PRD

| Hal | Keputusan | Alasan |
|---|---|---|
| Fisika kendaraan | Rapier dikunci di bidang XZ, tinggi dihitung dari peta | Cukup untuk dorong, tabrak, dan massa. Jauh lebih ringan untuk STB |
| Tepi jalan | Dijepit fungsi rute yang sama di klien dan server | Prediksi klien tidak perlu WASM |
| Skema Colyseus | Kelas skema di `server/src/state.ts`, antarmukanya di `shared/state.ts` | Mencegah dua salinan `@colyseus/schema` |
| Jalur realtime | Awalan `/rt` untuk matchmaking dan WebSocket | Satu aturan di reverse proxy |
| Database | `node:sqlite` | Tidak ada kompilasi native di STB |
| Tempat hanyut | Saluran sedalam 1,5 m di sisi Jalan H.R. Rasuna Said | Kedalaman di PRD 5.6 tidak pernah mencapai batas berenang 1,20 m |
| Dorong atau keringkan | Ditentukan posisi: depan/belakang mendorong, samping mengeringkan | Keduanya memakai tahan `E` |
| Jumlah pemain minimum | 1 | Permintaan pemilik proyek 24 Desember: tidak ada mode multiplayer yang harus dikumpulkan dulu |

## Fokus tinjauan

1. Tab ditutup saat menyetir: kendaraan mengerem, kursi kosong, pemain kembali dalam 60 detik dengan alat yang sama.
2. Tuan rumah keluar di lobi atau saat bermain: peran pindah, permainan lanjut.
3. Pesan rusak atau membanjir dari klien: diabaikan atau diputus, ruang lain tidak terganggu.
4. Dua pemain menekan kursi pengemudi bersamaan: satu yang dapat, satu jadi penumpang.
5. Kendaraan yang ditarik, dimuat, atau terperosok saat pemiliknya keluar: tidak ada rujukan menggantung.

## Tugas

- [ ] **1. Aturan bersama** `shared/{config,map,engine,effort,walker,drive,interact,score,state}.ts`, tes `server/test/rules.test.ts`: tabel basah 5.2, batas kedalaman 5.1, dorong 5.1, tenaga 5.3, jalan 5.5, kedalaman peta 5.6 (menit ke-10 dan ke-8,7), skor bagian 4.
- [ ] **2. Simulasi** `server/src/sim/{holes,Simulation}.ts`, tes `holes.test.ts` (1.000 seed) dan `simulation.test.ts`: dorong bersama, terperosok, tarik, muat, hanyut, menang, kalah.
- [ ] **3. Server** `server/src/{state,ArmadaRoom,api,db,text,index}.ts`, tes `room.test.ts` dengan klien asli: MP-1, MP-2, MP-4, MP-5, MP-6, MP-7, tuan rumah pindah, lubang tidak bocor, galat API.
- [ ] **4. Klien** `client/`: dunia, air, hujan, kendaraan, karakter, prediksi, interpolasi, HUD, lobi, hasil, sentuh, audio, suara.
- [ ] **5. Verifikasi di browser** dengan dua pemain, desktop dan ponsel, ditambah `server/scripts/loadtest.ts`.
- [ ] **6. Operasional** skrip deploy, contoh systemd dan nginx, `README.md`, `ASSETS.md`.


---

## Tambahan 24 Desember 2026 (permintaan pemilik proyek)

Mengubah PRD v0.3: tujuan bukan lagi sekadar sampai di flyover. `docs/PRD.md` diubah pada bagian bergabung (v0.4) serta cerita, rute asli, dan tata letak (v0.5), atas permintaan pemilik proyek.

- **Bergabung kapan saja (PRD v0.4):** berangkat cukup satu orang, ruang tidak ditutup saat bermain, yang menyusul muncul di belakang rombongan (`JOIN` di `shared/config.ts`) dan tidak menahan kemenangan. Tuan rumah bisa mengeluarkan pemain kapan saja.
- **Titipan:** kucing oren, 3 paket, dispenser, dan 2 warga tersebar di rute. Digendong atau dinaikkan ke kendaraan, dihitung saat berada di zona Posko SAR (s >= FINISH_S). Syarat menang PRD tetap berlaku. Uang masuk ke kas armada walau misi gagal, sebesar yang sudah sampai.
- **Bengkel:** kas dan peningkatan disimpan di ruang, bukan di database. Dibeli di Pos Siaga.
- **Keseimbangan:** perahu dan gerobak miring menurut letak penumpang, arah badan (A/D), arus, dan belokan. Pada kemiringan 1 kendaraan terbalik, semua penumpang dan titipan jatuh, lalu harus dibalikkan bersama.
- **Tergelincir:** motor yang berbelok terlalu kencang di air tergelincir sekitar 1,2 detik.
- **Suara menurut jarak:** teredam oleh jarak, bergema di underpass, tertutup air saat berenang. Tetap hanya di armada privat (PRD 7.4).
- **Peta Jakarta:** skema kota di lobi dan di dalam permainan. Sejak PRD v0.5 rutenya memakai jalan asli: Pondok Karya, Underpass Mampang, Rasuna Said, Flyover Kuningan (`docs/riset-cerita.md`).
- **Gaya motor dan mobil:** 4 rupa motor dan 5 rupa mobil (SUV kotak, MPV putih, crossover merah, van hitam, angkot biru), kemampuan sama. Mobil mogok di jalan memakai model yang sama, bus mogok menjadi bus listrik. Tanpa merek dan logo.
- **Berkas suara:** efek dan frasa cepat dari ElevenLabs disimpan di `client/sounds/`, sintesis menjadi cadangan. Tidak ada permintaan ke ElevenLabs saat bermain.

### Urutan kerja

1. Permainan bisa dimainkan utuh: menu, lobi, jalan, hasil.
2. Pemeriksaan: tes, dua pemain di browser, ukuran HP, keamanan.
3. **Sesudahnya:** bentuk dihaluskan lewat Blender (5.3, tanpa jendela): bodi mobil melengkung, sudut dibulatkan, detail mengikuti lengkung, hasil `.glb` disimpan di repo beserta skripnya. Batas segitiga tetap 300 ribu.

Batas berkas saat dikerjakan paralel: tipe di `client/contracts.ts`, `shared/state.ts`, dan `shared/config.ts`.

## Perubahan arah 24 Desember 2026, malam (PRD v0.6)

Pemilik proyek meminta tokoh dan tata letak seperti layar pilih tokoh, "simple dan playfull, jangan ribet2", lalu "rombak cara main". Dari pilihan yang ditawarkan, yang dipilih "Terobos santai".

**Bagian "Tambahan" di atas yang tidak berlaku lagi:** titipan yang digendong, bengkel dan kas, keseimbangan, tergelincir, dan seluruh aturan mesin, tenaga dorong, alat, serta jalan kaki di Tugas 1 dan 2. Aturan yang berlaku ada di PRD bagian 4 sampai 6.

| Hal | Keputusan | Alasan |
|---|---|---|
| Pemain dan kendaraan | Satu state yang sama | Tidak ada lagi kursi, naik, turun, atau kendaraan tanpa pemilik |
| Fisika | `shared/ride.ts` buatan sendiri, Rapier dilepas | Prediksi klien dan hasil server memakai fungsi yang sama persis |
| Lubang | Terlihat sebagai pusaran dalam 34 m | Tidak ada tongkat duga lagi, jadi harus bisa dihindari dengan mata |
| Mogok | Mengering sendiri 3 per detik | Pemain sendirian yang tidak tahu tombolnya tetap bisa lanjut |
| Riwayat | Tabel baru `run_riders` | Kolom lama tidak punya arti lagi. Tabel lama tidak dihapus dari database yang sudah ada |
| Warga dan macet | Warga hiasan, mobil macet rintangan | Permintaan pemilik proyek supaya jalannya hidup |

Durasi diukur dengan bot: 2 menit 45 detik (motor, rapi) sampai sekitar 5 menit (ceroboh). Belum diukur dengan orang.
