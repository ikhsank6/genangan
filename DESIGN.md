# Arah desain: rambu jalan di tengah hujan

Diminta pemilik proyek pada 31 Desember 2026: layar yang sederhana seperti game NYELIP, ringan tanpa 3D, kendaraan dan jalan semi-realistis. Ini menggantikan arah "pilih warga" yang memakai adegan 3D dan nama raksasa miring.

**Pembacaan desain:** layar game santai untuk main cepat di HP dan laptop, dengan bahasa visual rambu jalan dan papan duga air.
Dial: ENERGY 3 / RHYTHM 1 / MOTION 2. RHYTHM 1 disengaja: semua layar memakai susunan yang sama supaya sekali belajar langsung paham.

Dari NYELIP hanya diambil kesederhanaannya. Tokoh, gambar, warna, dan susunan rambunya milik sendiri.

## Aturan paling penting: simpel

1. Satu layar menjawab satu pertanyaan. Beranda: ke mana, siapa, dan naik apa. Jalan: ke mana. Hasil: sampai jam berapa.
2. Satu tombol kuning di tiap layar.
3. Yang jarang dipakai (cara main, peta, pengaturan) cukup tautan kecil.
4. Kalau ragu sesuatu perlu tampil, jangan ditampilkan.

## Warna

| Nama | Hex | Peran |
|---|---|---|
| Biru rambu | `#0b4a9b` | Papan judul, tab, tombol, joystick. Biru papan petunjuk jalan |
| Biru rambu tua | `#082f66` | Bibir bawah tombol |
| Putih | `#f7f9fb` | Panel isi dan tulisan di atas biru |
| Tinta | `#0e1f38` | Tulisan di atas putih dan kuning, alas petunjuk |
| Kuning lampu | `#ffc52e` | Yang sedang dipilih dan tombol utama. Tidak untuk hal lain di antarmuka |
| Merah | `#bf1f1c` | Bahaya, selalu bersama kata |
| Jingga LED `#ffb43a` di atas `#14120d` | | Hanya alat ukur: jam dan spidometer |

Warna tokoh adalah penanda pemain: dipakai di ponconya, lingkar wajahnya, dan garis bawah namanya. Tema tetap, tanpa pilihan terang atau gelap, karena latarnya selalu senja hujan.

## Huruf

**Plus Jakarta Sans** untuk semua teks, dipilih pemilik proyek. 800 untuk judul, angka, dan tombol. 500 sampai 700 untuk kalimat. Angka memakai `tabular-nums`. Paling kecil 13 px. Tanpa huruf besar semua, kecuali "OTW!".

## Menu dan hasil

- Papan rambu biru di atas, panel putih di bawahnya, keduanya berdiri di dua tiang seperti rambu sungguhan. Itu ciri yang dipakai di semua layar.
- Pilihan misi menyatu dengan rambu judul: nama daerahnya di tiga pelat, tujuannya di baris panah. Yang dipilih kuning. Di armada, pelat yang tidak bisa diganti bertepi putus-putus.
- Beranda di laptop: papan di kiri, tokoh dan kendaraannya besar di kanan, pilihan kendaraan di bawahnya.
- Beranda di HP: kendaraan di atas, panel di bawah. Tombol kuning selebar layar dan terlihat tanpa menggulir pada 390 × 844.
- Nilai kendaraan diambil dari `VEHICLES`, tidak pernah karangan.

## Bermain

```text
[18.58.12 ditunggu 19.00]   ---o------------(o) Flyover Kuningan     (suara) (jeda)
1.240 poin x3               [Jalan H.R. Rasuna Said  Halte Karet 280 m]

                                   (jalan)

| papan duga                                                         ( 43 )
| air naik dari bawah layar                                          ( km/j )
```

- Tengah layar milik jalan. Tulisan di sana hanya muncul saat ada yang perlu dilakukan, satu per satu.
- **Air di layar adalah air di mesin.** Permukaannya naik seiring basahnya, dengan papan duga di tepi kiri dan kata "Mesin kemasukan air" atau "Mogok".
- **Spidometer** di kanan bawah: angka besar, busur 12 ruas, tiap ruas 5 km/jam. Bahannya sama dengan jam LED.
- Teman terlihat dari namanya di atas kepala dan wajahnya di garis rute.
- **HP:** joystick lonjong di kiri, karena setirnya hanya ke kiri dan kanan. Satu tombol bulat di kanan: biru untuk "Rem", kuning untuk "Hidupkan" dan "Bantu". Spidometer di atas tombol itu, atau di sampingnya kalau layarnya mendatar.

## Jalan

- Senja hujan di jam pulang kerja: langit ungu kelabu, lampu kuning, dan pantulannya di aspal basah.
- Yang dangkal terang, yang dalam gelap. Nasi bungkus berderet di jalur dangkal. Ini petunjuk utama, bukan tulisan.
- Rambu di tepi jalan rapat seperti di kota: larangan, peringatan, perintah, petunjuk, pengarah tikungan, dan nama jalan. Tiangnya di trotoar dan tidak pernah menutupi lajur.
- Jalan kecil terlihat dari mulutnya yang terbuka di trotoar, dan papan hijau sebelumnya menulis nama serta keadaannya. Di dalamnya rumah rapat, kabel melintang, dan warga di depan pintu.
- Kendaraan, orang, dan bangunan memakai cahaya senja yang sama, supaya potret model dan tekstur menyatu.
- Ombak truk adalah punggung air cokelat dengan buih yang pecah di puncaknya, bukan garis putih.
- Model mengikuti bentuk umum di Jakarta, tanpa logo dan nama produk. Baliho dan nama usaha karangan.

## Gerak

Gerak hanya menjawab sesuatu: papan nama jalan turun saat ganti babak, poin muncul saat didapat, tombol turun saat ditekan. `prefers-reduced-motion` menghentikan hujan bergerak, percikan, dan animasi papan.

## Yang wajib

Kontras WCAG AA, target sentuh 44 px, bisa dipakai dengan papan ketik, garis fokus terlihat, dan bahaya selalu disertai kata.

## Bahasa

Bahasa Indonesia sehari-hari, kalimat pendek, menyebut tindakan yang terjadi. Tombol "OTW, berangkat", bukan "Mulai". Humor datang dari situasi, tidak pernah dari korban banjir.
