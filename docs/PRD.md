# PRD: Banjir Jakarta: Survival Armada

| | |
|---|---|
| Versi | 0.6 (cara main dirombak: terobos santai, simpel, dan enam tokoh) |
| Tanggal | 24 Desember 2026 |
| Platform | Web (browser desktop dan ponsel), tanpa instalasi |
| Genre | Arcade santai. Dimainkan sendiri, dan orang lain bisa bergabung untuk saling bantu (maksimal 4 orang) |
| Teknologi | Three.js (klien), Node.js + Colyseus (server realtime dan API), TypeScript |

**Cara membaca dokumen ini.** Arah permainan dan jawaban atas pilihan cara main berasal dari pemilik proyek. Angka dan aturan rinci adalah usulan yang masih bisa diubah setelah diuji main. Semua angka gameplay ada di satu berkas, `shared/config.ts`. Kalau angka di sini dan di berkas itu berbeda, berkas itu yang berlaku. Keputusan ada di [bagian 14](#14-keputusan).

---

## 1. Ringkasan

Air naik di Jalan Pondok Karya, Mampang, tetapi shift malam di Kuningan tetap masuk. Pilih satu warga, pilih satu kendaraan, lalu terobos: lewat Underpass Mampang, menyelip di antara mobil macet di Jalan H.R. Rasuna Said, sampai ke Flyover Kuningan yang kering.

Yang perlu dipikirkan hanya satu: **jangan terlalu lama di air dalam**. Kalau bar Basah penuh, motormu mogok. Tekan `E` berulang sampai hidup lagi. Teman yang mendekat bisa ikut menekan, dan mesinnya hidup lebih cepat.

**Momen yang harus terasa di setiap permainan:** antrean mobil menutup jalan, ada papan kayu di belakangnya, kamu tancap gas, melompat ke atap mobil, menyambar kucing oren, lalu mendarat di air dan mesin langsung batuk.

## 2. Tujuan dan batasan

### Tujuan

1. Langsung bisa dimainkan tanpa penjelasan: gas, belok, lompat, tolong teman.
2. Bisa diselesaikan sendirian, dan lebih ramai serta lebih ringan kalau ada teman.
3. Lucu dan dekat dengan keseharian: macet, tukang parkir, warung yang tetap buka.
4. Satu permainan selesai dalam 3 sampai 6 menit, jadi enak diulang.
5. Berjalan lancar di laptop biasa dan ponsel kelas menengah.

### Bukan tujuan versi pertama

- PvP, dunia terbuka, atau lebih dari 4 pemain per ruang.
- Berjalan kaki bebas, alat, toko, uang, peningkatan kendaraan, dan kerusakan permanen.
- Simulasi fluida sungguhan. Air adalah permukaan dengan ketinggian dan arus yang dihitung.
- Akun email/Google atau pembelian.
- Obrolan suara di armada publik, dan obrolan lintas armada.
- Aplikasi native.

### Yang membuat game ini gagal walau secara teknis jalan

- Pemain harus membaca petunjuk dulu sebelum bisa jalan.
- Kendaraan terasa licin, berat, atau tersangkut di benda yang tidak jelas.
- Pemain buntu dan harus mengulang dari awal.
- Korban banjir jadi bahan ejekan.

## 3. Pemain dan pengalaman

**Sasaran:** orang usia 15–35 yang akrab dengan suasana Jakarta, bermain sendirian atau bersama sampai 3 teman, dari laptop atau ponsel.

**Nada:** santai, ramai, dan hangat. Humornya datang dari situasi yang dikenal, seperti sopir yang menunggu di atap mobilnya atau warga yang tetap main gaple. Tidak ada adegan kematian dan tidak ada darah. Tidak memakai merek kendaraan, logo instansi, atau tokoh nyata.

**Nama tempat.** Nama jalan, underpass, halte, dan flyover memakai nama asli dari jalur yang pernah banjir. Nama usaha, nama warga, dan nomor RT karangan. Jarak dan bentuk jalannya dipadatkan untuk permainan. Beranda menyebut bahwa ini hanya permainan, bukan info banjir, dan bahwa menerobos banjir di dunia nyata berbahaya.

### 3.1 Tokoh

Enam warga, satu warna satu orang. Kemampuannya sama, jadi pilihannya murni selera.

| Warna | Nama | Siapa |
|---|---|---|
| Merah | Sari | Kurir malam. Belum pernah telat. |
| Kuning | Jaja | Tukang parkir. Hafal semua lubang. |
| Biru | Rojak | Ojek pangkalan. Tahu jalan tikus. |
| Hijau | Bu Tini | Tukang sayur. Banjir tetap jualan. |
| Ungu | Dewa | Anak band. Gitarnya sudah diungsikan. |
| Oranye | Pak Gino | Relawan RT. Pensiun cuma di kertas. |

Badannya dilebih-lebihkan: kepala, tangan, dan sepatu besar, rambut tebal, wajah ekspresif. Rinciannya di [DESIGN.md](../DESIGN.md).

### 3.2 Cerita

Menjelang magrib di Jalan Pondok Karya. Air sudah masuk ke jalan, tetapi kantor di Kuningan bilang shift malam tetap masuk. Di sepanjang jalan ada titipan untuk posko: nasi bungkus, obat, dan seekor kucing oren yang terjebak di atap mobil.

Ceritanya disusun dari kejadian yang benar-benar diberitakan. Sumber dan tanggalnya ada di [riset-cerita.md](riset-cerita.md).

| Kejadian nyata | Yang ditemui pemain | Prioritas |
|---|---|---|
| Pekerja di Pondok Karya naik perahu karet ke kantor karena tidak diberi libur (2026) | Alasan berangkat, dan perahu karet sebagai kendaraan | P0 |
| Rasuna Said macet dan hanya satu lajurnya yang bisa dilewati (2025) | Jalur dangkal dan antrean mobil di babak ketiga | P0 |
| Ojek gerobak menyeberangkan motor (2026) | Kendaraan gerobak dan papan tarifnya di pinggir jalan | P0 |
| Mie ayam tetap buka, pembelinya naik ke kursi (2020) | Warung yang tetap buka di babak pertama | P0 |
| Warga memancing di depan sekolah yang terendam dan dapat lele (2025) | Pemancing di teras | P0 |
| Kucing terjebak empat hari dan dijemput perahu (2013) | Kucing oren di atap mobil | P0 |
| Warga mengetuk tiang listrik sebagai peringatan banjir | Bunyi "teng, teng, teng" saat masuk babak baru | P0 |
| Air dari hulu tiba berjam-jam kemudian walau Jakarta tidak hujan | Banjir kiriman: hujan reda, air tetap naik | P1 |

**Batas humor.** Yang lucu adalah kantor yang tidak libur dan macet yang tidak bergerak, bukan orang yang kehilangan barang. Orang yang terjatuh, terluka, atau tewas tidak dijadikan bahan cerita. Anak yang bermain di air banjir juga tidak ditampilkan, karena berbahaya kalau ditiru.

## 4. Alur permainan

```text
Buka web ─> pilih warga, isi nama ─> Main ─────> pilih kendaraan ─> Berangkat ─> jalan ─> Flyover Kuningan
                                  └─ Ikut teman ─> langsung ke tempat rombongan berada           │
                                                                                                  v
                                                       Main lagi (ruang yang sama) <─────────── Hasil
```

**Putaran inti (berulang tiap 10–20 detik):** lihat ke depan → pilih jalur dangkal, celah, atau papan → ambil titipan → keluar dari air dalam sebelum Basah penuh.

### Selesai

| Kondisi | Aturan |
|---|---|
| **Menang** | Minimal satu orang sampai di Flyover Kuningan. Setelah orang pertama sampai, yang lain punya 60 detik untuk menyusul. Kalau semua yang ikut sejak awal sudah sampai, permainan langsung selesai |
| **Dijemput tim penolong** | Menit ke-12 dan belum ada yang sampai |

Tidak ada kalah di tengah jalan. Mogok, masuk lubang, dan menabrak hanya membuang waktu.

**Bintang:** satu karena sampai, satu lagi kalau 40% titipan terkumpul, dan satu lagi di 70%.

**Nilai:** titipan × 10, tiap teman yang dibantu +50, dan +2 per detik yang tersisa sebelum menit ke-8.

**Julukan di layar hasil**, satu untuk tiap orang: Montir (paling banyak membantu), Kurir (paling banyak titipan), Paling kering (tidak pernah mogok), Paling cepat.

## 5. Detail gameplay

### 5.1 Kendaraan

Setiap pemain selalu naik kendaraannya sendiri.

| | Motor | Mobil | Gerobak | Perahu karet |
|---|---|---|---|---|
| Sifat | Lincah, tapi gampang mogok | Tahan air, susah menyelip | Pelan, tidak pernah mogok | Ngebut di air dalam, seret di air dangkal |
| Laju di air dangkal | 23 km/jam | 21 km/jam | 18 km/jam | 14 km/jam |
| Laju di air dalam | 14 km/jam | 16 km/jam | 14 km/jam | 24 km/jam |
| Batas air | 30 cm | 48 cm | tidak ada | tidak ada |
| Lebar | 0,76 m | 1,9 m | 1,4 m | 1,7 m |
| Lompat | tinggi | rendah | sedang | rendah |

Motor punya 4 rupa dan mobil 5 rupa. Kemampuannya sama.

### 5.2 Basah dan mogok

Satu bar, 0 sampai 100, hanya untuk motor dan mobil.

| Situasi | Perubahan |
|---|---|
| Air di roda lebih tinggi dari batas | naik 7 per detik, sampai 20 per detik kalau 20 cm di atas batas |
| Air di bawah batas | turun 15 per detik |
| Sedang melompat, di papan, atau di atap mobil | dihitung dari tinggi rodanya, jadi melompat membantu |
| Masuk lubang | +12 |

- **Penuh berarti mogok.** Tokohnya turun dan mendorong. Gas tetap bekerja, tetapi pelan.
- **Menghidupkan mesin:** tekan `E` berulang (atau tahan). Tiap tekanan mengurangi Basah 4. Di bawah 40 mesinnya hidup dan kebal air 3 detik.
- **Teman dalam jarak 7 m** bisa ikut menekan `E`, jadi berdua dua kali lebih cepat.
- Yang tidak menekan apa pun tetap mengering sendiri pelan-pelan, jadi tidak pernah buntu.

### 5.3 Rintangan

| Rintangan | Tanda | Akibat | Cara melewati |
|---|---|---|---|
| **Air dalam** | Warnanya lebih gelap. Yang dangkal lebih terang | Basah naik, laju turun | Ikuti jalur dangkal, atau lompat |
| **Mobil macet dan mobil mogok** | Lampu rem, klakson, sopir di atap | Tertahan | Menyelip, memutar, atau naik papan ke atapnya |
| **Lubang gorong-gorong** | Pusaran air, terlihat mulai 34 m | Tersangkut 1,4 detik, lalu terpental keluar | Hindari atau lompati |
| **Polisi tidur** | Riak di permukaan | Terlontar sedikit | Boleh dimanfaatkan untuk melompat |
| **Arus** di Rasuna Said | Arah sampah hanyut | Terseret ke samping, paling terasa di perahu | Lawan dengan setir |
| **Sampah hanyut** | Terlihat di permukaan | Laju turun sebentar | Hindari |

Letak lubang diacak setiap permainan. Server menjamin selalu ada satu jalur selebar mobil, dan tidak ada lubang di dekat tempat mulai, papan, dan tempat mendaratnya.

**Papan kayu** ada di empat tempat. Dua di antaranya mengarah ke atap antrean mobil macet.

### 5.4 Yang diambil

Diambil dengan melewatinya. Titipan masuk hitungan bersama.

| Benda | Nilai | Letak |
|---|---|---|
| Nasi bungkus | 1 | Berderet di jalur dangkal, sekaligus menunjukkan jalan. Beberapa melengkung di udara sesudah papan |
| Obat posko | 5 | Di pinggir yang lebih dalam |
| Kucing oren | 10 | Satu ekor, di atap mobil macet |
| Kresek knalpot | – | Bukan titipan. Kebal air dan lubang 9 detik, muncul lagi setelah diambil |

### 5.5 Peta: tiga babak

Panjang rute sekitar 1.030 m, dipadatkan dari jalur asli Mampang ke Kuningan. Urutannya sama dengan aslinya, dari selatan ke utara, jadi Monas dan gedung pusat kota terlihat di depan.

| | 1. Jalan Pondok Karya | 2. Underpass Mampang | 3. Jalan H.R. Rasuna Said |
|---|---|---|---|
| Panjang | 350 m | 180 m | 500 m |
| Kedalaman awal | 15–27 cm | 24–58 cm | jalur dangkal di bawah 27 cm, jalur utama sampai 65 cm |
| Laju naik air | 1 cm/menit | 2 cm/menit | 1,5 cm/menit |
| Catatan nyata | 90 cm pada 13 Desember 2026 | Ditutup pada 8 Maret 2026, 40–50 cm | 40 cm pada 7 Juli 2025, hanya satu lajur yang bisa dilewati |
| Suasana | Pagar rumah, pos ronda, warung mie ayam, warga memancing di teras | Gelap, lampu berkedip, gema, dinding basah | Gedung tinggi, halte, antrean mobil, lampu kota memantul di air |
| Yang dipelajari | Belok, lompat, lubang, papan pertama | Batas air dan Basah | Menyelip di antara macet, naik ke atap, membaca arus |

Pada menit ke-0, motor bisa melewati seluruh rute tanpa mogok kalau tepat di jalur dangkal. Semakin lama, semakin sempit sisanya.

Waktu di dalam game bergerak dari sore ke malam. Hujan menguat bertahap.

**Orang dan macet.** Trotoar berisi warga yang lewat berpayung, nongkrong, main gaple, dan memancing. Sopir yang mobilnya terjebak duduk menunggu. Antrean mobil adalah rintangan sungguhan dan selalu menyisakan celah selebar mobil.

### 5.6 Kontrol

| Aksi | Desktop | Ponsel |
|---|---|---|
| Gas, rem | `W`, `S` | Tombol kanan |
| Belok | `A`, `D` | Tombol kiri |
| Lompat | `Spasi` | Tombol Lompat |
| Hidupkan mesin, bantu teman | `E`, berulang atau ditahan. Kalau tidak ada yang mogok: klakson | Tombol yang sama |
| Roda perintah | Tahan `Q` | Tombol perintah |
| Obrolan teks, bicara | `Enter`, tahan `V` | Tombol obrolan, tahan tombol mikrofon |
| Peta, menu | `M`, `Esc` | Ikon di kanan atas |

Panah di papan ketik sama dengan `WASD`. Kalau setirnya dilepas, kendaraan meluruskan diri mengikuti jalan. Kamera mengikuti dari belakang dan tidak perlu diatur.

### 5.7 HUD

```text
Underpass Mampang                                              Sari   di depan 40 m
Halte Patra Kuningan 120 m                                     Budi   mogok
Titipan 23/157   02:14

                                  (jalan)

30 cm                          E  Bantu Budi
Basah ▰▰▰▰▱▱▱▱▱▱ kemasukan air
```

- Yang selalu tampil hanya tempat, waktu, titipan, regu, kedalaman air, dan bar Basah.
- Tengah layar kosong. Tulisan tombol hanya muncul saat ada yang bisa dilakukan.
- Bahaya selalu disertai kata, bukan hanya warna.
- Teman di luar layar ditunjukkan dengan panah tepi layar, nama, dan jarak.

### 5.8 Bicara dengan teman

Ada tiga cara, dan permainan harus tetap bisa diselesaikan tanpa ketiganya.

| Cara | Tersedia di |
|---|---|
| Roda perintah, 8 frasa: *Awas lubang!*, *Gas terus!*, *Pelan!*, *Berhenti!*, *Kiri*, *Kanan*, *Dorong!*, *Tolong!* | Semua armada |
| Obrolan teks | Semua armada |
| Obrolan suara | Armada privat |

- Frasa muncul di atas kepala pengirim dan sebagai gerakan tangan.
- Teks maksimal 120 karakter dan 5 pesan per 10 detik. Pesan tampil sebagai teks biasa, kata kasar disamarkan, dan tidak disimpan ke database.
- Suara mati saat pertama masuk. Izin mikrofon baru diminta ketika pemain menekan tombolnya. Bawaannya tekan untuk bicara. Suara mengecil menurut jarak, bergema di underpass, dan tidak direkam.
- Tiap pemain bisa membisukan pemain lain, untuk suara dan teks sekaligus.

## 6. Orang lain bergabung dan saling bantu

Tidak ada mode multiplayer yang terpisah. Setiap permainan bisa dimulai sendirian, dan setiap permainan terbuka untuk orang lain yang punya kode atau tautannya. Yang bergabung terlihat oleh semua pemain dengan nama di atas kepalanya, dan bisa langsung menolong.

### 6.1 Masuk ke armada

- **Main:** langsung membuka armada sendiri. Armada itu punya kode 6 karakter tanpa huruf/angka yang mirip (0/O, 1/I), dan tautan `…/?armada=K7RM2X`. Keduanya tersedia di lobi dan di menu selama perjalanan.
- **Ikut teman:** lewat tautan atau kode. Pemain baru hanya memilih warga dan mengisi nama, lalu langsung masuk, juga saat rombongan sudah di jalan.
- **Cari Armada** (P1): daftar ruang publik yang masih punya tempat.

### 6.2 Status pemain

| Status | Terlihat sebagai |
|---|---|
| Memuat | Siluet dan persentase muat |
| Di dalam game | Karakter penuh, keadaannya ditulis di daftar regu |
| Menyambung ulang | Karakter diam setengah transparan dan hitung mundur 60 detik |
| Keluar | Karakter hilang, pemberitahuan "Tono keluar" |

### 6.3 Aturan

- **Nama di atas kepala** selalu tampil untuk semua pemain lain.
- **Berangkat dan Main lagi** boleh ditekan siapa saja, juga sendirian. Yang masih memuat menyusul di jalan.
- **Masuk di tengah permainan** boleh kapan saja selama ada tempat kosong. Pemain muncul 5 m di belakang pemain paling belakang, jauh dari lubang dan mobil. Yang menyusul tidak menahan akhir permainan.
- **Saling bantu:** siapa pun yang dekat bisa ikut menghidupkan mesin.
- **Putus koneksi:** kursi ditahan 60 detik. Kendaraannya mengerem sendiri dan tidak ditunggu di garis akhir.
- **Tuan rumah keluar:** peran pindah otomatis ke pemain yang paling lama bergabung. Permainan tidak berhenti.
- **Pemain mengganggu:** tiap pemain bisa membisukan orang lain untuk dirinya sendiri. Tuan rumah bisa mengeluarkan pemain kapan saja, dan yang dikeluarkan tidak bisa masuk lagi ke armada itu.

### 6.4 Kriteria penerimaan

| ID | Kriteria |
|---|---|
| MP-1 | Saat pemain B masuk, karakter dan namanya terlihat di layar pemain A dalam ≤ 1 detik setelah B selesai memuat |
| MP-2 | Pemain yang masuk belakangan melihat pemain, kendaraan, titipan yang tersisa, dan tinggi air yang sama dengan pemain lain |
| MP-3 | Pada latensi 100 ms, gerakan pemain lain terlihat mulus tanpa lompatan > 0,5 m dalam kondisi normal |
| MP-4 | Posisi satu kendaraan yang sedang melaju di dua layar selisih ≤ 0,5 m |
| MP-5 | Browser ditutup lalu dibuka lagi dalam 60 detik: pemain kembali ke kendaraan, tempat, dan titipan yang sama |
| MP-6 | Pemain kelima ditolak dengan pesan "Armada sudah penuh" dan tawaran membuat armada baru |
| MP-7 | Pesan teks terlihat oleh semua anggota armada dalam ≤ 500 ms, dan tidak terlihat oleh pemain yang membisukan pengirimnya |
| MP-8 | Empat pemain di jaringan berbeda bisa saling mendengar. Jika sambungan suara gagal, muncul pemberitahuan dan permainan, teks, serta roda perintah tetap berjalan |
| MP-9 | Pemain A berangkat sendirian. Pemain B masuk di tengah jalan: ia muncul di dekat A dalam ≤ 1 detik setelah selesai memuat, namanya terlihat di atas kepala, dan ia bisa ikut menghidupkan mesin A yang mogok |

## 7. Arsitektur

### 7.1 Pendekatan yang dipertimbangkan

| Pendekatan | Kelebihan | Kekurangan |
|---|---|---|
| **A. Server menghitung semuanya** (dipilih) | Satu kebenaran untuk titipan, tabrakan, dan bantuan. Tuan rumah boleh keluar. Sulit dicurangi | Perlu server dengan CPU yang cukup |
| B. Satu pemain jadi host | Server ringan | Host keluar berarti permainan bubar. Host selalu diuntungkan |
| C. Tiap klien menghitung kendaraannya | Paling mudah dibuat | Mudah dicurangi, dan dua orang bisa mengambil titipan yang sama |

Pendekatan A dipilih supaya orang bisa datang dan pergi kapan saja tanpa permainannya berubah.

### 7.2 Susunan sistem

```mermaid
flowchart LR
    subgraph Browser
        UI[HUD dan menu]
        R[Three.js<br/>render, air, hujan]
        P[Prediksi pemain sendiri<br/>interpolasi pemain lain]
        A[Audio 3D]
        V[Obrolan suara]
    end
    subgraph Server["Proses Node.js"]
        API[REST API]
        MM[Matchmaker Colyseus]
        Room[ArmadaRoom<br/>simulasi 30 Hz]
    end
    DB[(SQLite)]
    Teman[Browser pemain lain]
    Browser -- "HTTPS /api/v1" --> API
    Browser -- "WSS: permainan, teks, sinyal suara" --> Room
    V -- WebRTC langsung --> Teman
    API --> MM --> Room
    API --> DB
    Room -- hasil permainan --> DB
```

| Bagian | Pilihan | Alasan |
|---|---|---|
| Render | Three.js + Vite + TypeScript | Sama dengan portal dan game yang sudah ada, termasuk versi Three.js-nya |
| Realtime | Colyseus 0.18, klien `@colyseus/sdk` | Ruang, sinkronisasi state, reservasi kursi, dan sambung ulang sudah tersedia |
| Fisika | Buatan sendiri di `shared/ride.ts` | Hanya perlu lingkaran melawan kotak, papan, dan lompatan. Kode yang sama dipakai server dan prediksi klien, tanpa WASM |
| Suara | WebRTC antarpemain, sinyal lewat ruang Colyseus | Suara tidak melewati server game, jadi tidak membebani STB. Cukup untuk 4 orang |
| API | Router HTTP bawaan Colyseus, validasi Zod | Satu proses, satu port |
| Data | SQLite | Satu server, data kecil, tanpa layanan tambahan |
| Runtime | Node.js ≥ 22 | Syarat Colyseus 0.18 |

### 7.3 Struktur folder

```text
shared/   Angka, peta, aturan kendaraan, dan nilai. Fungsi murni tanpa dependensi npm
server/   Ruang Colyseus, simulasi, REST API, SQLite
client/   Three.js, HUD, audio, input
art/      Bentuk dasar model dan skrip Blender. Hasilnya di client/models/
deploy/   Contoh konfigurasi dan skrip pengiriman
dev/      Halaman uji, tidak ikut dibangun
```

Root dan `server/` memakai satu `node_modules` (npm workspaces). Klien dipasang di portal Dolanan sebagai berkas statis, server dipasang terpisah.

Aturan kendaraan, air, dan Basah ditulis sekali di `shared/`. Server memakainya sebagai hasil resmi, klien memakainya untuk prediksi, dan tes otomatis memeriksanya tanpa membuka browser.

### 7.4 Sinkronisasi

- Simulasi server 30 Hz dengan `setFixedTimestep`. State dikirim 20 Hz (nilai bawaan Colyseus, 50 ms).
- Klien mengirim **input**, bukan posisi: nomor urut, gas, setir, dan lompat.
- Kendaraan sendiri diprediksi di klien, lalu dikoreksi halus dari server. Pemain lain ditampilkan dengan jeda interpolasi 100 ms.
- Titipan yang tersentuh langsung hilang di layar sendiri, lalu server memastikan siapa yang mendapatkannya.
- Tinggi air dan arus dihitung dari waktu server dan data peta, jadi tidak perlu dikirim terus-menerus.
- **Posisi lubang hanya dikirim ke pemain yang sudah dekat** (34 m) lewat `StateView`. Seed tidak pernah dikirim. Ini mencegah kecurangan lewat devtools.
- Trafik terukur 24 Desember 2026: sekitar 3 KB/detik per pemain dalam ruang berisi empat bot.
- **Suara:** tiap pemain mengirim ke 3 teman, sekitar 3 × 32 kbps ≈ 96 kbps unggah. Pemain yang jaringannya menolak sambungan langsung memakai relay TURN di STB.
- Sambungan WebRTC langsung memperlihatkan alamat IP antarpemain. Karena itu suara hanya aktif di armada privat, yang isinya orang yang saling mengundang.

### 7.5 State ruang

```ts
ArmadaState {
  phase: "lobby" | "countdown" | "playing" | "results"
  code, name, hostId, elapsedMs, countdownMs, lastCallMs, score, total
  players: Map<sessionId, { name, color, status, pick, style, x, z, yaw, speed, steer, y, vy, mode, wet, hold, shield, items, arrivedMs, seq, ping }>
  items:   Map<id, { kind, x, z, y, taken }>
  debris:  Map<id, { x, z, yaw }>
  hazards: Map<id, { x, z }>   // disaring per pemain
}
```

| Klien → server | Isi |
|---|---|
| `input` | `seq, throttle, steer, jump` |
| `loaded`, `pick`, `start`, `again`, `kick` | Aksi lobi |
| `bantu` | Satu ketukan tombol `E`. Server yang menentukan mesin siapa |
| `phrase`, `chat`, `mute` | Komunikasi |
| `rtcSignal` | `to, data`. Diteruskan hanya ke anggota armada yang sama |

| Server → klien | Kapan |
|---|---|
| `playerJoined`, `playerLeft`, `playerReconnected` | Perubahan anggota |
| `ride` | Lompat, mendarat, mogok, lubang, tabrakan, polisi tidur, sampah |
| `cranked`, `started`, `taken`, `arrived`, `lastCall` | Bantuan, titipan, dan garis akhir |
| `phrase`, `chat`, `horn`, `rtcSignal` | Komunikasi |
| `matchEnded` | Hasil |

## 8. REST API

Dasar: `/api/v1`, JSON, `Authorization: Bearer <token>` kecuali yang ditandai publik.

| Metode dan path | Fungsi |
|---|---|
| `POST /sessions` (publik) | Buat pemain tamu dari nama dan warna, kembalikan token |
| `GET /me`, `PATCH /me` | Lihat dan ubah nama, warna, jumlah main, bintang |
| `GET /rooms` | Daftar armada publik yang bisa dimasuki |
| `POST /rooms` | Buat armada, kembalikan kode dan reservasi kursi |
| `POST /rooms/{code}/join` | Masuk dengan kode, kembalikan reservasi kursi |
| `GET /config` (publik) | Data kendaraan, peta, dan versi protokol |
| `GET /leaderboard?teamSize=&period=` (publik) | 50 skor teratas, `period` = `week` atau `all` |
| `GET /runs/{id}` (publik) | Rincian satu permainan untuk halaman hasil |
| `GET /healthz` (publik) | Status proses dan jumlah ruang |

Contoh membuat armada:

```http
POST /api/v1/rooms
{ "name": "Armada Ciliwung", "visibility": "private", "mapId": "jakarta-01" }

201 Created
{
  "code": "K7RM2X",
  "inviteUrl": "<PUBLIC_BASE_URL>/?armada=K7RM2X",
  "reservation": { "name": "armada", "roomId": "…", "sessionId": "…", "processId": "…" }
}
```

Klien memakai `reservation` lewat `client.consumeSeatReservation()`. Reservasi hangus setelah 15 detik, jadi aset lobi dimuat **sebelum** meminta kursi.

Format galat: `{ "error": { "code": "ROOM_FULL", "message": "Armada sudah penuh" } }`

| Kode | HTTP | Kapan |
|---|---|---|
| `INVALID_INPUT` | 400 | Isian tidak valid |
| `UNAUTHORIZED` | 401 | Token salah atau kedaluwarsa |
| `ROOM_NOT_FOUND` | 404 | Kode tidak ada atau ruang sudah bubar |
| `ROOM_FULL`, `ROOM_CLOSED` | 409 | Penuh, atau sudah melewati batas masuk |
| `VERSION_MISMATCH` | 409 | Header `X-Client-Version` tidak cocok dengan versi protokol server. Tampilkan tombol muat ulang |
| `RATE_LIMITED` | 429 | Terlalu banyak permintaan |
| `SERVER_FULL` | 503 | Jumlah ruang mencapai batas STB. Pemain diminta mencoba lagi sebentar lagi |

**Hasil permainan hanya ditulis oleh server.** Tidak ada endpoint untuk mengirim skor.

### Data tersimpan

| Tabel | Kolom |
|---|---|
| `players` | `id, name, color, token_hash, created_at, last_seen_at` |
| `runs` | `id, map_id, seed, team_size, outcome, stars, score, duration_ms, sector, created_at` |
| `run_riders` | `run_id, player_id, name, vehicle, arrived_ms, items, helped, stalls` |

Tidak ada email, nomor telepon, atau lokasi. Pemain tamu yang tidak aktif 180 hari dihapus. Riwayat permainannya tetap ada tanpa kaitan ke pemain.

## 9. Frontend

**Layar:** Beranda, Lobi, Permainan, Menu (permainan tetap berjalan), Hasil, Pengaturan, dan layar galat (WebGL tidak didukung, server tidak terjangkau, versi lama). Cari Armada dan Papan Peringkat menyusul di P1.

**Tata letak.** Semua layar memakai satu susunan: adegan 3D memenuhi layar, tokoh besar di kanan, satu nama raksasa miring dan satu tombol kuning di kiri. Satu layar menjawab satu pertanyaan. Rinciannya ada di [DESIGN.md](../DESIGN.md).

**Air dan cuaca**
- Permukaan air berupa mesh dengan shader: gelombang, pantulan sederhana, warna keruh cokelat, dan riak hujan.
- Air dangkal lebih terang daripada air dalam, supaya jalur aman bisa dibaca dari kejauhan.
- Jejak gelombang mengikuti kendaraan. Garis basah terlihat di dinding dan bodi kendaraan.
- Hujan memakai partikel instanced di sekitar kamera.
- Efek visual tidak memengaruhi fisika, jadi kualitas rendah tetap adil.

**Audio**
- Hujan, mesin normal/batuk/mogok, starter, lompatan, ambilan, klakson macet, dan gema underpass.
- Suara mesin teman dan pusaran lubang diposisikan 3D.
- Setiap isyarat suara penting punya padanan visual.

**Aset:** cel-shading dengan bentuk yang dihaluskan di Blender. Semua model dibuat sendiri dan dicatat di `ASSETS.md`. Klien tidak mengunduh apa pun dari pihak ketiga.

## 10. Persyaratan non-fungsional

| Area | Target |
|---|---|
| Kinerja klien | 60 FPS di laptop dengan GPU terintegrasi, 30 FPS di ponsel kelas menengah |
| Beban render | ≤ 150 draw call dan ≤ 300 ribu segitiga pada kualitas sedang |
| Unduhan awal | ≤ 8 MB sampai lobi. Aset sektor dimuat saat di lobi |
| Browser | Chrome, Edge, Firefox, dan Safari, dua versi terakhir |
| Server (STB) | Sasaran 10 ruang penuh (40 pemain) dengan total CPU ≤ 70% dan semua ruang selesai dihitung dalam satu tick (33 ms, p95). Hasil ukur M0 menjadi batas ruang resmi |
| Jaringan | Masih nyaman dimainkan pada latensi 150 ms dengan packet loss 2% |
| Keamanan | Validasi semua input, batas 60 pesan/detik per klien, token acak disimpan sebagai hash, pemeriksaan origin WebSocket, kredensial TURN berlaku singkat |
| Nama pemain | 2–16 karakter, filter kata kasar Indonesia dan Inggris, selalu ditampilkan sebagai teks biasa |
| Aksesibilitas | Teks untuk isyarat suara, kata selain warna, `E` bisa ditahan sebagai pengganti menekan berulang, opsi kurangi guncangan kamera |
| Pemantauan | Jumlah ruang dan pemain, durasi tick, putus koneksi, dan galat klien tanpa data pribadi |

## 11. Deployment

Portal Dolanan sekarang hanya berkas statis di STB. Klien game ini ikut di-build dan di-deploy bersama portal lewat `scripts/deploy-stb.sh`, tetapi server realtime membutuhkan proses Node yang terus berjalan. Ada tiga hal yang bertambah:

1. **Folder server terpisah.** Skrip deploy portal menjalankan `rsync --delete` ke `/opt/apps/dolanan/public`, sehingga berkas server atau database yang ditaruh di sana **akan terhapus**. Server memakai folder sendiri, misalnya `/opt/apps/armada`, dengan skrip deploy sendiri.
2. **Reverse proxy** harus meneruskan `/api`, jalur matchmaking, dan koneksi WebSocket ke Node melalui HTTPS/WSS.
3. **Pengelola proses** dengan restart otomatis. Saat deploy, server berhenti menerima ruang baru dan menunggu permainan aktif selesai, paling lama 20 menit.

**Kapasitas.** Server berjalan di STB. Kemampuannya menjalankan 10 ruang belum diukur di mesinnya. Di laptop pengembangan, 10 ruang penuh selesai dihitung dalam sekitar 5 ms per langkah. Jika hasilnya di bawah sasaran, urutannya: turunkan simulasi ke 20 Hz, kurangi benda hanyut, lalu batasi jumlah ruang. Pemain yang datang saat penuh menerima `SERVER_FULL`, bukan permainan yang tersendat.

**Alamat game** mengikuti portal: `https://dolanan.kholilaziz.id/games/survival-armada-jakarta/`. Tautan undangan dibentuk dari pengaturan `PUBLIC_BASE_URL`, jadi alamat bisa diganti tanpa mengubah kode. M0 dan M1 cukup diuji di jaringan lokal. Obrolan suara (M2) harus diuji lewat alamat HTTPS atau localhost, karena browser hanya memberi izin mikrofon di sana.

**Relay suara.** TURN membutuhkan port yang bisa dijangkau dari internet. Jika STB berada di balik tunnel yang hanya meneruskan HTTP, relay harus ditaruh di tempat lain, atau pemain dengan jaringan ketat memakai teks dan roda perintah.

## 12. Prioritas dan tahapan

| Prioritas | Fitur |
|---|---|
| **P0** (rilis pertama) | Tamu, 6 tokoh, main sendirian, ikut teman lewat tautan kapan saja, nama di atas kepala, sambung ulang, 4 kendaraan, Basah dan mogok, bantu teman, lompat, papan dan atap, lubang, macet, titipan, roda perintah, obrolan teks, obrolan suara di armada privat, bisukan pemain, 3 babak, hasil, kontrol ponsel |
| **P1** | Cari Armada publik, papan peringkat, ombak truk, banjir kiriman (hujan reda, air tetap naik) |
| **P2** | Peta baru, tokoh baru, suara di armada publik (lewat relay), kosmetik |

| Tahap | Hasil | Selesai jika |
|---|---|---|
| **M0. Uji risiko** | Beban server di STB | Uji beban di STB selesai dan batas jumlah ruang ditetapkan |
| **M1. Enak dikendarai** | Pondok Karya dengan motor: gas, belok, lompat, lubang, titipan | Orang yang belum pernah main sampai ke underpass tanpa dijelaskan |
| **M2. Rute penuh** | Tiga babak, empat kendaraan, macet, bantu teman, suara, hasil | MP-8 lulus. Rata-rata durasi 3–6 menit |
| **M3. Siap rilis** | Seni final, audio, ponsel, pengaturan, dan pemantauan | Semua target bagian 10 lulus |
| **M4. Setelah rilis** | Fitur P1 | Diprioritaskan dari hasil uji main |

## 13. Pengujian dan ukuran keberhasilan

**Tes otomatis:** Basah dan batas air tiap kendaraan, lompatan, papan, lubang, jaminan jalur aman untuk 1.000 seed, bot yang menyelesaikan rute dengan keempat kendaraan, dan alur masuk/putus/sambung ulang dengan klien asli.

**Tes manual tiap tahap:** 2 desktop + 2 ponsel, serta jaringan yang diperlambat (150 ms, loss 2%).

| Ukuran | Target awal |
|---|---|
| Pemain dari tautan undangan yang berhasil masuk lobi | ≥ 90% |
| Permainan yang dimulai lalu dimainkan sampai layar hasil | ≥ 70% |
| Sampai di flyover pada percobaan pertama | ≥ 80% |
| Tiga bintang pada percobaan pertama | ≤ 15% |
| Yang memilih "Main lagi" | ≥ 50% |
| Pemain yang pernah membantu teman, dalam permainan berisi 2 orang atau lebih | ≥ 60% |

"Main lagi" paling penting, karena permainannya memang pendek dan dibuat untuk diulang.

### Risiko

| Risiko | Penanganan |
|---|---|
| Kendaraan terasa tersendat karena koreksi server | Klien dan server memakai fungsi yang sama. Diuji pada latensi 100 dan 150 ms |
| STB tidak kuat | Uji beban di M0, lalu langkah kapasitas di bagian 11 |
| Suara gagal tersambung di sebagian jaringan seluler | Relay TURN, dan permainan selalu bisa diselesaikan dengan roda perintah |
| Obrolan dipakai untuk mengganggu | Bisukan per pemain, filter kata, batas pesan, dan suara hanya di armada privat |
| Terlalu mudah setelah beberapa kali main | Bintang ketiga butuh 70% titipan. Letak lubang dan titipan berubah tiap permainan |
| Air terlalu berat di ponsel | Shader sederhana pada kualitas rendah, tanpa pantulan |
| Nama jalan asli dikira info banjir sungguhan | Beranda dan layar muat menyebut ini hanya permainan. Tidak ada kedalaman atau peringatan yang ditampilkan sebagai kondisi hari ini |
| Tema menyinggung korban banjir | Ikuti panduan nada di bagian 3 dan minta tanggapan beberapa warga daerah rawan banjir sebelum rilis |

## 14. Keputusan

| # | Topik | Keputusan | Status |
|---|---|---|---|
| 1 | Pemain per armada | 1 sampai 4. Bisa mulai sendirian, orang lain bergabung kapan saja | Diputuskan |
| 2 | Lokasi server | STB | Diputuskan |
| 3 | Alamat game | `dolanan.kholilaziz.id/games/survival-armada-jakarta/`, mengikuti portal | Usulan |
| 4 | Obrolan di rilis pertama | Ada: teks di semua armada, suara di armada privat | Diputuskan. Pembagian teks dan suara adalah usulan |
| 5 | Nama tempat | Jalan Pondok Karya, Underpass Mampang, Jalan H.R. Rasuna Said, dan Flyover Kuningan. Nama jalan asli, usaha dan warga karangan | Diputuskan. Pilihan jalurnya adalah usulan dari riset |
| 6 | Cerita | Disusun dari kejadian yang diberitakan, sumbernya dicatat | Diputuskan |
| 7 | Cara main | Terobos santai: gas, belok, lompat, satu bar Basah, `E` untuk menghidupkan dan membantu. Alat, bengkel, uang, starter, keseimbangan, dan tali dihapus | Diputuskan |
| 8 | Tokoh dan tata letak | Enam warga bergaya layar pilih tokoh, satu susunan untuk semua layar, simpel | Diputuskan |
| 9 | Kemampuan tokoh | Semua sama. Membedakannya berarti mengubah aturan | Usulan |
