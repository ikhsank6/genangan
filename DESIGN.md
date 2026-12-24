# Arah desain: pilih warga, langsung jalan

Dipilih pemilik proyek pada 24 Desember 2026, malam, dengan contoh layar pilih tokoh dari sebuah game balap: "seperti ini karakter designnya", "layout game nya juga", "simple dan playfull, jangan ribet2". Ini menggantikan arah "layar ikut kebanjiran" (garis air, jadwal ronda, dan papan duga di menu).

**Pembacaan desain:** game survival santai di browser untuk usia 15–35 tahun, bergaya layar pilih tokoh: satu tokoh besar yang ekspresif, satu nama raksasa miring, dan sedikit sekali pilihan.
Dial: ENERGY 3 / RHYTHM 1 / MOTION 2. RHYTHM 1 disengaja: semua layar memakai susunan yang sama supaya sekali belajar langsung paham.

Yang diambil dari contoh hanya cara menyusunnya. Tokoh, nama, warna, dan hurufnya milik kita sendiri.

## Aturan paling penting: simpel

1. Satu layar menjawab satu pertanyaan. Beranda: siapa kamu. Lobi: naik apa. Bermain: seberapa dalam. Hasil: sampai atau tidak.
2. Paling banyak satu kalimat penjelasan di tiap layar.
3. Satu tombol kuning di tiap layar.
4. Hal yang jarang dipakai (kode, pengaturan, peta) cukup tombol kecil di kanan atas.
5. Kalau ragu sesuatu perlu tampil, jangan ditampilkan.

## Susunan tunggal

```text
Banjir Jakarta                                             Ikut teman   Pengaturan

                                                      (tokoh 3D besar, seluruh badan,
Pilih warga            <- kuning, miring               bergaya, dengan kendaraannya.
SARI                   <- raksasa, putih, miring       Jalanan di belakangnya cerah dan
Kurir malam. Belum pernah telat.                       terlihat utuh)
┌strip─────────────────────────────────/
│ Laju 23   Tahan air 30   Lompat 82  /   <- hanya di lobi
└────────────────────────────────────/
/wajah/ /wajah/ /WAJAH/ /wajah/ /wajah/ /wajah/   <- petak; terpilih = kuning
Nama kamu [________]   /▓▓ Main ▓▓/
```

- Semua isi rata kiri dalam satu kolom selebar paling banyak 46% layar. Tokoh memakai sisanya dan boleh setinggi layar.
- Di belakang kolom kiri ada gradasi biru tua yang memudar ke kanan. Tugasnya satu: membuat teks putih terbaca di atas adegan. Tidak ada kotak, kartu, atau garis tepi di belakang teks.
- **Kata kecil di atas nama** (kuning, miring) berisi perintah layar itu: "Pilih warga", "Pilih kendaraan". Bukan hiasan.
- **Nama raksasa**: 800, huruf besar semua, miring 10°, putih, tanpa garis tepi. Di 1280 px tingginya kira-kira 110 px.
- **Strip nilai**: satu bilah biru tua dengan ujung kanan miring. Tiap nilai: kata, angka, dan 10 ruas. Angkanya dari `VEHICLES`, tidak pernah karangan. Nilai terbaiknya kuning.
- **Petak pilihan**: persegi miring 6° berisi potret 3D dan nama di bawahnya. Terpilih: latar kuning, teks biru tua, sedikit lebih besar. Yang lain biru tua.
- Setiap memilih: nama berganti dengan hentakan 160 ms, tokoh bergaya (melambai, mengepal, berkacak pinggang). Itu saja geraknya.

| Layar | Kata kecil | Nama raksasa | Kalimat | Strip | Petak | Tombol kuning |
|---|---|---|---|---|---|---|
| Beranda | Pilih warga | nama tokoh | satu kalimat tentangnya | tidak ada | 6 tokoh | Main |
| Lobi | Pilih kendaraan | MOTOR | "Lincah, tapi gampang mogok." | Laju, Air dalam, Tahan air, Lompat | 4 kendaraan | Berangkat |
| Hasil | 3 menit 42 detik | SAMPAI | satu kalimat kejadian asli terpenting | Titipan, Bantu, Nilai, dan bintang | wajah regu dan julukannya | Main lagi |
| Muat, galat | tidak ada | MUAT / PUTUS | satu kalimat | persen muat | tidak ada | hanya saat galat |

- Beranda: isian nama dan tombol "Main" sebaris di bawah petak. "Ikut teman" membuka satu isian kode. Datang lewat tautan: tombolnya "Ikut".
- Lobi: rupa kendaraan dipilih dengan petak kecil di sebelah nama, tanpa judul. Kanan atas: wajah regu, "Ajak teman", "Menu". Siapa pun boleh menekan "Berangkat".
- Semua warga sama kuat. Karena itu beranda tidak punya strip nilai.

## Bermain

```text
Underpass Mampang                                              Sari   di depan 40 m
Halte Patra Kuningan 120 m                                     Budi   mogok
Titipan 23/157   02:14

                                  (jalan)

30 cm                          E  Bantu Budi
Basah ▰▰▰▰▱▱▱▱▱▱ kemasukan air
```

- Empat sudut, tidak ada panel. Teks putih dengan bayangan keras biru tua supaya terbaca di atas adegan.
- **Kedalaman** adalah angka terbesar. Di bawahnya satu bar **Basah** 10 ruas dengan satu kata: aman, kemasukan air, mogok. Gerobak dan perahu tidak punya bar.
- Tengah layar kosong. Tulisan tombol muncul hanya saat ada yang bisa dilakukan, dan membesar sedikit tiap ketukan.
- Regu satu baris per orang: nama dan satu keadaan. Mogok ditulis dengan kata, bukan hanya warna.
- 20 detik pertama ada satu baris petunjuk tombol, lalu hilang.
- Potongan kejadian hanya untuk mogok, lubang, kucing, dan sampai. Kartu babak memakai huruf raksasa yang sama. Keduanya paling lama 1,5 detik.
- **Air membaca jalannya:** yang dangkal terang, yang dalam gelap. Nasi bungkus berderet di jalur dangkal. Ini petunjuk utama, bukan tulisan.

## HP

- Tegak 390 px: tokoh di setengah atas, kolom teks di setengah bawah dengan gradasi dari bawah. Petak digeser ke samping. Tombol kuning selebar layar dan selalu terlihat.
- Saat bermain: nama tempat dan kedalaman di atas. Ibu jari kiri belok, ibu jari kanan gas, rem, dan lompat. Tombol `E` muncul saat dibutuhkan.
- Mendatar 844 × 390: susunan desktop, tanpa kalimat penjelasan.

## Warna

| Nama | Hex | Peran |
|---|---|---|
| Putih kain | `#f1f4ee` | Teks |
| Biru tua | `#0e2352` | Gradasi, strip, petak, teks di atas kuning |
| Biru cat | `#17357a` | Petak saat disentuh, laci |
| Kuning lampu | `#ffc52e` | Yang sedang dipilih dan tombol utama. Tidak untuk hal lain |
| Merah cat | `#bf1f1c` | Bahaya, selalu bersama kata |

Warna tokoh adalah penanda pemain: dipakai sebagai warna terbesar di pakaiannya, pelat nama di atas kepala, dan garis bawah petaknya. Tema tetap, tanpa pilihan terang/gelap, karena latarnya adegan senja yang sama.

## Huruf

**Plus Jakarta Sans** untuk semua teks, dipilih pemilik proyek. Dua peran saja: 800 miring untuk nama raksasa, kata kecil, angka, dan tombol; 500 tegak untuk kalimat dan isian. Angka memakai `tabular-nums`. Huruf besar semua hanya untuk nama raksasa.

## Bentuk

Miring searah hujan untuk yang bisa dipilih dan nama raksasa. Kalimat dan isian tegak. Tanpa pil, tanpa kaca buram, tanpa pendar, tanpa bayangan lembut.

## Cerita di layar

Kalimat fakta hanya dari `docs/riset-cerita.md`. Kartu babak: nama jalan raksasa dan satu kalimat.

| Saat | Kalimat |
|---|---|
| Babak 1, PONDOK KARYA | Ada yang ke kantor naik perahu karet. Kita coba dulu yang ada. |
| Babak 2, UNDERPASS MAMPANG | Pompanya menyala, airnya belum habis. |
| Babak 3, RASUNA SAID | Cuma satu lajur yang dangkal. Gantian. |
| SAMPAI | Flyover Kuningan, kering. Tinggal absen. |
| DIJEMPUT | Tim penolong datang duluan. Kantor sudah dikabari. |

Peringatan "Ini hanya permainan, bukan info banjir. Di dunia nyata, jangan diterobos." tetap ada, kecil, di bawah beranda.

## Yang wajib

Kontras WCAG AA, target sentuh 44 px, bisa dipakai dengan papan ketik (panah berpindah petak, Enter memilih), garis fokus mengikuti bentuk petak, `prefers-reduced-motion` mematikan hentakan, bahaya selalu disertai kata.

## Warga (tokoh pemain)

Enam orang, satu warna satu orang. Memilih tokoh sama dengan memilih warna, jadi server tidak berubah. Badannya dilebih-lebihkan: kepala besar, tangan dan sepatu besar, siluet yang berbeda-beda. Rambut berupa gumpalan tebal, alis tebal, senyum lebar.

| Warna | Nama | Siapa | Siluet |
|---|---|---|---|
| Merah | Sari | Kurir malam. Belum pernah telat. | Tegap, rambut ikal pirang kecokelatan sebahu, jas hujan diikat di pinggang, sepatu bot |
| Kuning | Jaja | Tukang parkir. Hafal semua lubang. | Pendek gempal, topi rimba, kumis, peluit |
| Biru | Rojak | Ojek pangkalan. Tahu jalan tikus. | Jangkung kurus, jambul, jaket digulung |
| Hijau | Bu Tini | Tukang sayur. Banjir tetap jualan. | Berkerudung, badan bulat, sepatu bot |
| Ungu | Dewa | Anak band. Gitarnya sudah diungsikan. | Kurus, rambut berduri, tanpa lengan |
| Oranye | Pak Gino | Relawan RT. Pensiun cuma di kertas. | Besar, janggut putih, rompi pelampung |

Semuanya karangan. Tanpa seragam instansi, tanpa logo.

## Dunia 3D: anime cel-shading

- Cahaya bertingkat tiga (`client/world/toon.ts`), garis tepi biru tinta `#1a1838`, warna jenuh. Hujan tidak berarti abu-abu: senja biru, merah muda, dan jingga, lalu malam nila.
- Sumber warna di jalan: etalase minimarket, papan neon, spanduk pecel lele, dan lampu rem. Semuanya memantul memanjang di air. Nama toko karangan, nama jalan dan halte asli.
- Warga di pinggir jalan dan mobil macet membuat jalannya hidup: orang lewat berpayung, yang main gaple, memancing, nongkrong di minimarket, dan sopir yang menunggu di atap mobilnya. Antrean mobil adalah rintangan sungguhan (`OBSTACLES`, `macet`), dan selalu menyisakan celah selebar mobil.
- Bahasa komikal: asap hitam berbentuk simbol saat mogok, garis biru di dahi saat panik, garis kecepatan saat ngebut. Semua efek punya arti di permainan. Garis kecepatan mati pada `prefers-reduced-motion`.
- Babak pertama punya warung mie ayam yang tetap buka dengan pembeli di atas kursi, warga yang memancing dari teras, dan papan ongkos ojek gerobak. Semuanya dari kejadian nyata.
- Model motor dan mobil mengikuti bentuk yang umum di Jakarta, tanpa logo dan nama produk.

## Gambar

Semua gambar di menu dan HUD berasal dari model 3D di dalam game: potret warga, potret kendaraan, dan wajah regu. Tidak ada logo: nama game ditulis sebagai teks.

## Bahasa

Bahasa Indonesia sehari-hari, kalimat pendek, menyebut tindakan yang terjadi. Tombol "Berangkat", bukan "Mulai". Humor datang dari situasi, tidak pernah dari korban banjir.
