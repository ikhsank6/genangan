# PRD: Banjir Jakarta: Survival Armada

| | |
|---|---|
| Versi | 0.5 (rute memakai jalan asli, cerita dari kejadian nyata, dan tata letak baru) |
| Tanggal | 24 Desember 2026 |
| Platform | Web (browser desktop dan ponsel), tanpa instalasi |
| Genre | Survival berbasis fisika. Dimainkan sendiri, dan orang lain bisa bergabung untuk saling bantu (maksimal 4 orang) |
| Teknologi | Three.js (klien), Node.js + Colyseus (server realtime dan API), TypeScript |

**Cara membaca dokumen ini.** Konsep, suasana, jenis kendaraan, dan mekanik kerja sama berasal dari brief. Angka, aturan rinci, arsitektur, dan prioritas adalah usulan. Semua angka gameplay adalah nilai awal untuk diuji main, disimpan di satu berkas konfigurasi, dan bukan janji final. Keputusan yang sudah diambil dan yang masih terbuka ada di [bagian 14](#14-keputusan).

---

## 1. Ringkasan

Air naik di Jalan Pondok Karya, Mampang, tetapi shift malam di Kuningan tetap masuk. Rombongan berangkat dengan kendaraan seadanya, melewati Underpass Mampang dan Jalan H.R. Rasuna Said, sampai ke Flyover Kuningan yang kering. Setiap kendaraan punya batas air sendiri. Motor matic cepat tapi mogok kalau knalpotnya kemasukan air. SUV kuat tapi berat kalau harus didorong. Gerobak dan perahu karet tidak punya mesin, tapi bisa membawa motor yang tidak sanggup lewat.

Rute ini bisa ditempuh sendirian, dan jadi lebih ringan setiap kali ada yang datang membantu. Satu orang menyetir, satu orang berjalan di depan mencari lubang gorong-gorong dengan tongkat, yang lain mendorong. Air terus naik, jadi rombongan tidak bisa menunggu.

**Momen yang harus terasa di setiap permainan:** motor batuk-batuk di tengah genangan, satu teman berteriak "gas terus!", yang lain lari mendorong, lalu pemandu mengangkat tangan karena menemukan lubang dua meter di depan.

## 2. Tujuan dan batasan

### Tujuan

1. Pemain langsung bermain tanpa menunggu siapa pun. Orang lain bisa **bergabung kapan saja**, terlihat sebagai karakter 3D dengan **nama di atas kepala**, dan bisa saling bantu.
2. Kerja sama muncul dari fisika dan situasi, bukan dari kelas karakter yang dikunci.
3. Pilihan kendaraan mengubah cara menyelesaikan rute, bukan hanya mengubah kecepatan.
4. Satu permainan selesai dalam 12–16 menit.
5. Berjalan lancar di laptop biasa dan ponsel kelas menengah.

### Bukan tujuan versi pertama

- PvP, dunia terbuka, atau lebih dari 4 pemain per ruang.
- Simulasi fluida sungguhan. Air adalah permukaan dengan ketinggian dan arus yang dihitung.
- Akun email/Google, toko, atau pembelian.
- Obrolan suara di armada publik, dan obrolan lintas armada.
- Aplikasi native.

### Yang membuat game ini gagal walau secara teknis jalan

- Satu pemain jago bisa menyelesaikan semuanya sementara yang lain menonton.
- Kendaraan teman terlihat melompat-lompat atau dorongan terasa tidak berpengaruh.
- Pemain merasa mati karena lubang yang mustahil diketahui.
- Korban banjir jadi bahan ejekan.

## 3. Pemain dan pengalaman

**Sasaran:** orang usia 15–35 yang akrab dengan suasana Jakarta, bermain sendirian atau bersama sampai 3 teman sambil mengobrol lewat suara, dari laptop atau ponsel.

**Nada:** tegang tapi hangat. Humornya datang dari situasi yang dikenal, seperti kursi plastik jadi penanda lubang atau warga yang memberi aba-aba "terus, terus, op!". Tidak ada adegan kematian: pemain yang hanyut ditolong dan kembali ke pos terdekat. Tidak memakai merek kendaraan, logo instansi, atau tokoh nyata.

**Nama tempat.** Nama jalan, underpass, halte, dan flyover memakai nama asli dari jalur yang pernah banjir. Nama usaha, nama warga, dan nomor RT karangan. Jarak dan bentuk jalannya dipadatkan untuk permainan. Beranda dan layar muat menyebut bahwa ini hanya permainan, bukan info banjir, dan bahwa menerobos banjir di dunia nyata berbahaya.

### 3.1 Cerita

Menjelang magrib di Jalan Pondok Karya, Mampang. Air sudah masuk ke jalan, tetapi kantor di Kuningan bilang shift malam tetap masuk. Rombongan berangkat dengan yang ada: motor, mobil, gerobak, atau perahu karet. Di jalan, tetangga menitipkan obat, seserahan pengantin, nasi bungkus, dan seekor kucing untuk diantar ke posko. Tujuannya Flyover Kuningan, karena di sana jalannya kering.

Ceritanya disusun dari kejadian yang benar-benar diberitakan. Sumber dan tanggalnya ada di [riset-cerita.md](riset-cerita.md).

| Kejadian nyata | Yang ditemui pemain | Prioritas |
|---|---|---|
| Pekerja di Pondok Karya naik perahu karet ke kantor karena tidak diberi libur (2026) | Alasan rombongan berangkat | P0 |
| Hanya satu lajur Rasuna Said yang bisa dilewati, pengendara bergantian (2025) | Jalur dangkal di babak ketiga | P0 |
| Ojek gerobak menyeberangkan motor seharga Rp20 ribu (2026) | Kendaraan gerobak dan papan tarifnya | P0 |
| Pengantin digendong melewati genangan ke pelaminan (2026) | Titipan "Seserahan pengantin" | P0 |
| Mie ayam tetap buka, pembelinya naik ke kursi (2020) | Warung yang tetap buka di babak pertama | P0 |
| Warga memancing di depan sekolah yang terendam dan dapat lele (2025) | Pemancing di teras | P0 |
| Kucing terjebak empat hari dan dijemput perahu (2013) | Titipan "Kucing oren" | P0 |
| Montir dadakan di pinggir jalan | "Bengkel dadakan" di lobi | P0 |
| Warga mengetuk tiang listrik sebagai peringatan banjir | Bunyi "teng, teng, teng" saat masuk babak baru | P0 |
| Air dari hulu tiba berjam-jam kemudian walau Jakarta tidak hujan | Banjir kiriman: hujan reda, air tetap naik | P1 |

**Batas humor.** Yang lucu adalah kantor yang tidak libur dan ongkos gerobak, bukan orang yang kehilangan barang. Orang yang terjatuh, terluka, atau tewas tidak dijadikan bahan cerita. Anak yang bermain di air banjir juga tidak ditampilkan, karena berbahaya kalau ditiru.

## 4. Alur permainan

```text
Buka web ─> isi nama + warna jas hujan ─> Beranda
                                           ├─ Main ─────────> Pos Siaga (lobi 3D)
                                           │                       │ pilih kendaraan, berangkat
                                           │                       v
                                           └─ Ikut Teman ──> langsung ke tempat rombongan berada
                                                                   │
                                                                   v
   Hasil <── Flyover Kuningan <── Rasuna Said <── Underpass Mampang <── Pondok Karya
     └─> Main lagi (ruang yang sama)
```

**Putaran inti (berulang tiap 30–60 detik):**
pandu dan cek jalan → pilih jalur → kendaraan lewat dengan gas terjaga → ada masalah (mogok, terperosok, hanyut) → tim menolong → keringkan mesin di tempat dangkal → lanjut.

### Menang dan kalah

| Kondisi | Aturan |
|---|---|
| **Menang** | Semua pemain yang ikut sejak berangkat dan masih tersambung berada di zona kering, dan minimal 1 kendaraan bermesin yang tidak mati total ikut sampai. Pemain yang menyusul tidak menahan kemenangan |
| **Kalah: evakuasi** | Menit ke-20 tercapai. Tim SAR menjemput, hasil dihitung sampai sektor terakhir |
| **Kalah: armada habis** | Semua kendaraan bermesin mati total |

**Bintang:** ★ sampai tujuan. ★★ sampai dengan semua kendaraan bermesin menyala. ★★★ seperti dua bintang, ditambah paling banyak 2 kali mogok selama permainan.

**Skor papan peringkat** (dipisah per jumlah pemain): 1.000 saat menang, +500 per kendaraan bermesin yang tiba menyala, +1 per detik tersisa sebelum menit ke-20, −100 per mogok, −50 per pemain hanyut.

## 5. Detail gameplay

### 5.1 Kendaraan

Jumlah kendaraan maksimal sama dengan jumlah pemain. Minimal satu harus bermesin.

| | Motor matic | SUV | Gerobak | Perahu karet |
|---|---|---|---|---|
| Tinggi knalpot | 0,30 m | 0,45 m | – | – |
| Tinggi filter udara | 0,45 m | 0,75 m | – | – |
| Kapasitas | 2 orang | 4 orang | 1 motor **atau** 3 orang | 4 orang **atau** 1 motor + 2 orang |
| Kecepatan kering / di air | 40 / 15 km/jam | 60 / 20 km/jam | jalan kaki | dayung, 5 km/jam |
| Kedalaman kerja | sampai 0,45 m | sampai 0,75 m | sampai 0,90 m | mulai 0,25 m |
| Didorong 1 / 2 / 3 orang | 1,0 / 1,6 / 1,6 m/s | 0,25 / 0,6 / 1,0 m/s | 1,0 / 1,4 / 1,4 m/s | digotong 2 orang di darat |
| Kelebihan | Lincah, muat di jalur sempit, mudah didorong | Tahan dalam, bisa menarik kendaraan lain | Menyelamatkan motor di air dalam | Satu-satunya yang aman di air sangat dalam |
| Kelemahan | Paling cepat mogok | Berat, ombaknya mengganggu motor | Lambat, butuh orang | Terbawa arus, bocor kena benda tajam |

Contoh dampak pilihan: tim dengan motor saja harus mendorong motor dalam keadaan mati melewati underpass. Tim dengan motor dan gerobak bisa menaikkannya dan tetap kering. Tim dengan SUV bisa lewat langsung, asal tiba sebelum air mencapai filter udara.

### 5.2 Mesin dan air (mekanik utama)

Setiap kendaraan bermesin punya **meter basah** 0–100.

```mermaid
stateDiagram-v2
    [*] --> Hidup
    Hidup --> Batuk: basah >= 60
    Batuk --> Hidup: basah < 60
    Batuk --> Mogok: basah = 100
    Hidup --> Mogok: filter udara terendam > 1 detik
    Batuk --> Mogok: filter udara terendam > 1 detik
    Mogok --> Hidup: starter, knalpot di atas air dan basah < 40
    Mogok --> MatiTotal: kerusakan >= 100
    MatiTotal --> [*]
```

| Situasi | Perubahan meter basah |
|---|---|
| Knalpot terendam, gas ditahan ≥ 35% | +1,5 × *r* per detik |
| Knalpot terendam, gas dilepas | +12 × *r* per detik |
| Knalpot di atas air, mesin menyala | −5 per detik |
| Knalpot di atas air, mesin mati | −1 per detik |
| Dikeringkan pemain (tahan `E`) | tambahan −4 per detik untuk tiap orang |

*r* = seberapa dalam knalpot terendam, dari 0 sampai 1, dan penuh pada 15 cm di atas lubang knalpot. Dengan knalpot terendam penuh, mesin bertahan sekitar 67 detik kalau gas ditahan dan 8 detik kalau gas dilepas. Inilah alasan teman berteriak "gas terus!".

- **Batuk:** tenaga turun 40%, suara tersendat, asap putih terlihat oleh semua pemain.
- **Ngebut dihukum.** Di atas 8 km/jam, muka air di depan kendaraan naik 1,5 cm per km/jam. Motor pada 15 km/jam menghadapi air 10,5 cm lebih tinggi.
- **Ombak ke teman.** SUV di atas 10 km/jam menaikkan air 10 cm bagi kendaraan lain dalam radius 6 m.
- **Starter dipaksa.** Menyalakan mesin saat belum memenuhi syarat menambah kerusakan 34. Tiga kali memaksa berarti mati total.
- **Mendorong motor mati melewati air dalam aman.** Meter basah akan penuh, tetapi tidak ada kerusakan. Setelah tiba di tempat dangkal, satu orang butuh 12 detik untuk mengeringkannya dari 100 ke 40.

### 5.3 Kerja sama

Semua pemain bisa melakukan semua tugas dan berganti kapan saja.

| Tugas | Yang dilakukan | Kenapa dibutuhkan |
|---|---|---|
| **Pengemudi** | Menjaga gas, memilih kecepatan, mengikuti aba-aba | Dari kursi pengemudi, tanda lubang tidak terlihat |
| **Pemandu** | Jalan di depan, menusuk air dengan tongkat, memasang penanda, memberi aba-aba | Satu-satunya cara andal menemukan lubang |
| **Pendorong** | Mendorong, mengangkat roda, menarik tali, mengeringkan mesin | Kendaraan mogok tidak bisa bergerak sendiri |

**Aturan tenaga untuk membebaskan kendaraan yang terperosok:** butuh 2 poin. Tiap orang yang mendorong memberi 1 poin, pengemudi dengan mesin menyala memberi 1 poin, dan tarikan tali dari kendaraan bermesin lain memberi 2 poin. Dengan aturan ini tim 2 orang tidak pernah buntu.

**Alat** (tiap pemain membawa 2, dipilih di Pos Siaga):

| Alat | Fungsi |
|---|---|
| Tongkat duga | Mengungkap lubang dalam jarak 2,5 m dan menunjukkan kedalaman air |
| Penanda (3 buah) | Ranting berkain merah yang terlihat semua pemain, seperti kebiasaan warga menandai lubang |
| Tali tambang | Menghubungkan dua kendaraan, atau menarik pemain hanyut dalam jarak 8 m |
| Senter | Penerangan di underpass dan aba-aba cahaya dari jauh |

**Komunikasi.** Ada tiga cara, dan permainan harus tetap bisa diselesaikan dengan cara pertama saja.

| Cara | Cocok untuk | Tersedia di |
|---|---|---|
| Roda perintah | Aba-aba cepat saat tangan sibuk menyetir atau mendorong | Semua armada |
| Obrolan teks | Lobi, mengatur strategi, pemain tanpa mikrofon | Semua armada |
| Obrolan suara | Koordinasi saat bermain | Armada privat |

*Roda perintah* berisi 8 frasa: *Awas lubang!*, *Gas terus!*, *Pelan!*, *Berhenti!*, *Kiri*, *Kanan*, *Dorong!*, *Tolong!*. Frasa muncul di atas kepala pengirim, di layar teman, dan sebagai gerakan tangan karakter. "Awas lubang!" juga menaruh ping di titik yang ditunjuk selama 8 detik.

*Obrolan teks*
- Maksimal 120 karakter dan 5 pesan per 10 detik. Pesan tampil sebagai teks biasa, kata kasar disamarkan.
- Pesan hanya untuk armada yang sama dan tidak disimpan ke database.
- Saat pengemudi membuka kolom teks, gas ditahan di nilai terakhir. Mengetik tidak boleh membuat mesin mogok.

*Obrolan suara*
- Mati saat pertama masuk. Izin mikrofon baru diminta ketika pemain menekan tombol suara.
- Bawaan: tekan untuk bicara. Bisa diubah ke mikrofon selalu aktif di Pengaturan.
- Nama pemain yang berbicara menyala di daftar tim dan di atas kepalanya. Volume hujan dan mesin turun sedikit selama ada yang bicara.
- Suara tidak direkam.
- Tiap pemain bisa membisukan pemain lain, untuk suara dan teks sekaligus.

### 5.4 Bahaya

| Bahaya | Tanda yang bisa dibaca | Akibat | Penyelesaian |
|---|---|---|---|
| **Lubang gorong-gorong** | Pusaran kecil, gelembung, sampah berputar. Hanya terlihat saat berjalan kaki dalam 8 m | Kendaraan: satu roda terperosok. Pejalan kaki: tersangkut | 2 poin tenaga, atau ditarik teman dalam 15 detik |
| **Arus** (Jalan H.R. Rasuna Said) | Arah sampah hanyut dan garis air | Mendorong ke samping 0,5–1,5 m/s | Berpegangan ke kendaraan, tali, atau jalan di sisi terlindung |
| **Ombak truk lewat** | Klakson dan sorot lampu 4 detik sebelumnya | Air naik 15 cm selama 3 detik | Naik ke tempat tinggi atau tahan gas |
| **Sampah dan benda hanyut** | Terlihat di permukaan | Menahan laju, membocorkan perahu | Singkirkan atau hindari |
| **Polisi tidur dan pembatas jalan** | Permukaan air beriak di atasnya | Sentakan, kecepatan hilang | Lewati pelan |

Posisi lubang diacak setiap permainan. Server menjamin selalu ada minimal satu jalur yang bisa dilewati, dan tidak ada lubang dalam 10 m dari titik mulai atau titik kembali.

### 5.5 Pemain di air

| Kedalaman | Efek |
|---|---|
| < 0,30 m | Bisa lari, 4 m/s |
| 0,30–0,70 m | Jalan 2 m/s, bisa mendorong |
| 0,70–0,90 m | Jalan 1 m/s, masih bisa mendorong |
| 0,90–1,20 m | Jalan 1 m/s, tidak bisa mendorong |
| > 1,20 m | Berenang dan terbawa arus |

Pemain yang tidak tertolong akan **hanyut**, lalu muncul kembali 10 detik kemudian di pos aman terakhir. Alat tidak hilang.

### 5.6 Peta: tiga sektor

Panjang rute sekitar 1.030 m, dipadatkan dari jalur asli Mampang ke Kuningan. Urutannya sama dengan aslinya, dari selatan ke utara, jadi Monas dan gedung pusat kota terlihat di depan. Pada kecepatan aman 8 km/jam butuh kurang lebih 8 menit tanpa masalah. Sisanya dipakai untuk memandu, mendorong, dan mengeringkan.

| | 1. Jalan Pondok Karya | 2. Underpass Mampang | 3. Jalan H.R. Rasuna Said |
|---|---|---|---|
| Panjang | 350 m | 180 m | 500 m |
| Kedalaman awal | 0,15–0,35 m | sampai 0,55 m | jalur dangkal 0,18–0,32 m, jalur utama 0,45–0,65 m |
| Laju naik air | 1 cm/menit | 2 cm/menit | 1,5 cm/menit |
| Catatan nyata | 90 cm pada 13 Desember 2026 | Ditutup pada 8 Maret 2026, 40–50 cm | 40 cm pada 7 Juli 2025, hanya satu lajur yang bisa dilewati |
| Suasana | Pagar rumah, pos ronda, warung mie ayam, warga memancing di teras | Gelap, lampu berkedip, gema, dinding basah | Gedung tinggi, halte, lampu kota memantul di air |
| Yang dipelajari | Menahan gas, mencari lubang, mendorong | Mengangkut motor, bekerja dalam gelap | Membaca arus, memilih jalur, menjaga jarak rombongan |
| Tekanan utama | Lubang di dekat selokan | Motor tidak bisa lewat dengan mesin menyala. Filter udara SUV terendam mulai menit ke-10 | Jalur dangkal hanya selebar 2,5 m. Titik terdalamnya merendam filter udara motor setelah menit ke-8,7 |
| Tempat aman | Teras pos ronda | Bahu Jalan Mampang Prapatan, lalu bahu Jalan Rasuna Said | Halte Patra Kuningan, Halte Karet Kuningan, lalu Flyover Kuningan |

Waktu di dalam game bergerak dari sore ke malam. Hujan menguat bertahap, sehingga jarak pandang ikut menurun.

### 5.7 Kontrol

| Aksi | Desktop | Ponsel |
|---|---|---|
| Jalan / setir | `WASD` | Joystick kiri |
| Gas | `W`, naik penuh dalam 1,2 detik. Tahan `Shift` untuk gas halus 45% | Tuas geser kanan |
| Lihat | Mouse | Geser layar |
| Naik, turun, ambil | `E` | Tombol konteks |
| Dorong, angkat, keringkan | Tahan `E` | Tahan tombol konteks |
| Pakai alat / ganti alat | Klik kiri / `1` `2` | Tombol alat |
| Starter mesin | `R` | Tombol starter |
| Roda perintah / klakson | Tahan `Q` / `H` | Tombol perintah / klakson |
| Obrolan teks / bicara | `Enter` / tahan `V` | Tombol obrolan / tahan tombol mikrofon |
| Menu | `Esc` | Ikon menu |

Kamera orang ketiga, supaya pemain melihat karakter sendiri, teman, dan permukaan air di sekitar kendaraan.

### 5.8 HUD

```text
┌──────────────────────────────────────────────────────────────┐
│ 2 Underpass Mampang     o──o──●──o──o──◎       07:42    Menu  │
│ Titipan 2/7, Rp210.000  Halte Patra Kuningan 85 m lagi        │
│                                                              │
│              [Budi]                                   │60│   │
│                🖐 "Awas lubang!"                       │50│   │
│                                          (motor dari  │40│   │
│ (wajah) Sari  menyetir motor              samping)    │30│<  │
│ (wajah) Budi  mendorong        E  Keringkan mesin ~~~~│20│~~ │
│ (wajah) Tono  menyambung 48 dtk  1 Tongkat  2 Penanda │10│   │
└──────────────────────────────────────────────────────────────┘
```

- **Papan duga air** di kanan bawah: kendaraan atau tubuh pemain terlihat dari samping, berdiri di depan papan bersenti. Garis airnya setinggi kedalaman sebenarnya, dan batas mogok ditandai di papan yang sama.
- **Peta jalur** di atas: tempat kering berikutnya ditulis namanya beserta jaraknya, seperti peta halte di atas pintu bus.
- Teman di luar layar ditunjukkan dengan panah tepi layar, nama, dan jarak. Kendaraan yang mogok atau pemain yang butuh tolong mendapat ikon berbeda, bukan hanya warna berbeda.

## 6. Orang lain bergabung dan saling bantu

Tidak ada mode multiplayer yang terpisah. Setiap permainan bisa dimulai sendirian, dan setiap permainan terbuka untuk orang lain yang punya kode atau tautannya. Yang bergabung terlihat oleh semua pemain dengan nama di atas kepalanya, dan bisa langsung menolong.

### 6.1 Masuk ke armada

- **Main:** langsung membuka armada sendiri. Armada itu punya kode 6 karakter tanpa huruf/angka yang mirip (0/O, 1/I), dan tautan `…/?armada=K7RM2X` dengan tombol Salin dan Bagikan. Keduanya tersedia di lobi dan di menu selama perjalanan.
- **Ikut Teman:** lewat tautan atau kode. Pemain baru hanya mengisi nama, lalu langsung masuk, juga saat rombongan sudah di jalan.
- **Cari Armada:** daftar ruang publik yang masih punya tempat, berisi nama armada, jumlah pemain, status, dan sektor. Pembuat ruang bisa memilih privat.

### 6.2 Pos Siaga (lobi 3D)

Lobi adalah pos ronda yang bisa dijelajahi, bukan daftar teks. Pemain baru muncul sebagai karakter dengan jas hujan berwarna, nama di atas kepala, dan animasi datang. Pemain bisa berjalan, melambai, mencoba klakson, dan memilih kendaraan sambil menunggu.

### 6.3 Status pemain

| Status | Terlihat sebagai |
|---|---|
| Memuat | Siluet dan persentase muat |
| Belum siap / Siap | Nama tanpa tanda / tanda centang. Hanya keterangan, tidak menahan keberangkatan |
| Di dalam game | Karakter penuh, aktivitas ditulis di daftar tim |
| Menyambung ulang | Karakter diam setengah transparan dan hitung mundur 60 detik |
| Keluar | Karakter hilang, pemberitahuan "Tono keluar" |

### 6.4 Aturan

- **Nama di atas kepala** selalu tampil untuk semua pemain lain: berjalan, naik kendaraan, berenang, atau sedang menyambung ulang.
- **Berangkat** cukup satu orang, asal ada minimal satu motor atau mobil. Teman yang belum siap menyusul di jalan.
- **Masuk di tengah permainan** boleh kapan saja selama ada tempat kosong. Pemain muncul beberapa meter di belakang rombongan, di air yang masih bisa diinjak dan jauh dari lubang. Kalau tidak ada tempat seperti itu, di pos aman terdekat.
- **Saling bantu:** yang baru masuk bisa langsung mendorong, mengeringkan mesin, menarik dengan tali, mencari lubang, membawa titipan, dan menyetir kendaraan yang kosong.
- **Putus koneksi:** kursi ditahan 60 detik. Kendaraan yang ditinggalkan mengerem halus dan bisa diambil alih teman.
- **Tuan rumah keluar:** peran pindah otomatis ke pemain yang paling lama bergabung. Permainan tidak berhenti karena simulasi ada di server.
- **Sendirian:** tenaga dorongnya digandakan supaya permainan bisa diselesaikan. Kembali normal begitu ada orang lain yang selesai memuat.
- **Pemain mengganggu:** tiap pemain bisa membisukan orang lain untuk dirinya sendiri. Tuan rumah bisa mengeluarkan pemain kapan saja, dan yang dikeluarkan tidak bisa masuk lagi ke armada itu.

### 6.5 Kriteria penerimaan

| ID | Kriteria |
|---|---|
| MP-1 | Saat pemain B masuk, karakter dan namanya terlihat di layar pemain A dalam ≤ 1 detik setelah B selesai memuat |
| MP-2 | Pemain yang masuk belakangan melihat semua pemain, kendaraan, penanda, tinggi air, dan status mesin yang sama dengan pemain lain |
| MP-3 | Pada latensi 100 ms, gerakan pemain lain terlihat mulus tanpa lompatan > 0,5 m dalam kondisi normal |
| MP-4 | Dua orang mendorong motor yang sama: ketiga layar menunjukkan motor bergerak ke arah yang sama, selisih posisi ≤ 0,5 m |
| MP-5 | Browser ditutup lalu dibuka lagi dalam 60 detik: pemain kembali ke karakter dan alat yang sama |
| MP-6 | Pemain kelima ditolak dengan pesan "Armada sudah penuh" dan tawaran membuat armada baru |
| MP-7 | Pesan teks terlihat oleh semua anggota armada dalam ≤ 500 ms, dan tidak terlihat oleh pemain yang membisukan pengirimnya |
| MP-8 | Empat pemain di jaringan berbeda bisa saling mendengar. Jika sambungan suara gagal, muncul pemberitahuan dan permainan, teks, serta roda perintah tetap berjalan |
| MP-9 | Pemain A berangkat sendirian. Pemain B masuk di tengah jalan: ia muncul di dekat A dalam ≤ 1 detik setelah selesai memuat, namanya terlihat di atas kepala, dan keduanya bisa mendorong kendaraan yang sama |

## 7. Arsitektur

### 7.1 Pendekatan yang dipertimbangkan

| Pendekatan | Kelebihan | Kekurangan |
|---|---|---|
| **A. Server menghitung semuanya** (dipilih) | Satu kebenaran untuk dorongan bersama. Tuan rumah boleh keluar. Sulit dicurangi | Perlu server dengan CPU yang cukup |
| B. Satu pemain jadi host | Server ringan | Host keluar berarti permainan bubar. Host selalu diuntungkan |
| C. Tiap klien menghitung kendaraannya | Paling mudah dibuat | Mendorong bersama saling bertentangan, padahal itu inti game |

Pendekatan A dipilih karena mekanik utamanya adalah beberapa orang memberi gaya ke benda yang sama.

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
        Room[ArmadaRoom<br/>simulasi 30 Hz + Rapier]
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
| Fisika | Rapier 3D (WASM) | Jalan di browser dan Node dengan kode yang sama |
| Suara | WebRTC antarpemain, sinyal lewat ruang Colyseus | Suara tidak melewati server game, jadi tidak membebani STB. Cukup untuk 4 orang |
| API | Router HTTP bawaan Colyseus, validasi Zod | Satu proses, satu port |
| Data | SQLite | Satu server, data kecil, tanpa layanan tambahan |
| Runtime | Node.js ≥ 22 | Syarat Colyseus 0.18 |

### 7.3 Struktur folder

Klien mengikuti aturan portal Dolanan: satu build Vite dari root repo, satu rute per game. Server punya `package.json` sendiri supaya dependensinya tidak ikut ke portal.

```text
dolanan/
├─ vite.config.ts                       # tambah entry game ini di rollupOptions.input
├─ tsconfig.json                        # tambah folder client/ dan shared/ ke "include"
├─ src/portal/games.ts                  # daftarkan game saat siap dimainkan
├─ public/games/survival-armada-jakarta/  # model, audio, tekstur
├─ public/thumbs/survival-armada-jakarta.jpg
└─ games/survival-armada-jakarta/
   ├─ PRD.md
   ├─ index.html                        # halaman game
   ├─ client/                           # Three.js, HUD, audio, input
   ├─ shared/                           # skema state, tipe pesan, konfigurasi angka, rumus air dan mesin
   └─ server/                           # ArmadaRoom, REST API, SQLite, package.json sendiri
```

Aturan air, meter basah, dan tenaga dorong ditulis sekali di `shared/` sebagai fungsi murni. Server memakainya sebagai hasil resmi, klien memakainya untuk prediksi, dan tes otomatis memeriksanya tanpa membuka browser.

### 7.4 Sinkronisasi

- Simulasi server 30 Hz dengan `setFixedTimestep`. State dikirim 20 Hz (nilai bawaan Colyseus, 50 ms).
- Klien mengirim **input**, bukan posisi: nomor urut, arah, gas, dan tombol.
- Karakter dan kendaraan yang dikendalikan sendiri diprediksi di klien, lalu dikoreksi halus dari server. Pemain lain ditampilkan dengan jeda interpolasi 100 ms.
- Saat didorong atau ditarik beberapa orang, posisi kendaraan mengikuti server sepenuhnya.
- Tinggi air dan arus dihitung dari waktu server dan data peta, jadi tidak perlu dikirim terus-menerus.
- **Posisi lubang tidak pernah dikirim ke klien sebelum terungkap.** Tandanya dikirim hanya ke pemain yang cukup dekat lewat `StateView`. Ini mencegah kecurangan lewat devtools.
- Perkiraan trafik: 28 objek × 20 byte × 20 Hz ≈ 11 KB/detik per pemain.
- **Suara:** tiap pemain mengirim ke 3 teman, sekitar 3 × 32 kbps ≈ 96 kbps unggah. Pemain yang jaringannya menolak sambungan langsung memakai relay TURN di STB.
- Sambungan WebRTC langsung memperlihatkan alamat IP antarpemain. Karena itu suara hanya aktif di armada privat, yang isinya orang yang saling mengundang.

### 7.5 State ruang

```ts
ArmadaState {
  phase: "lobby" | "countdown" | "playing" | "results"
  hostId, mapId, elapsedMs, sector
  players:  Map<sessionId, { name, color, status, x, y, z, yaw, anim, vehicleId, seat, tools[2], ping }>
  vehicles: Map<id, { type, x, y, z, quat, engine, wet, damage, throttle, stuck, driverId, towedBy, cargoId }>
  markers:  Map<id, { x, z, ownerId }>
  debris:   Map<id, { type, x, y, z, yaw }>
  hazards:  Map<id, { type, x, z, revealed }>   // disaring per pemain
}
```

| Klien → server | Isi |
|---|---|
| `input` | `seq, moveX, moveY, yaw, throttle, buttons` |
| `ready`, `selectVehicle`, `selectTools`, `start` | Aksi lobi |
| `interact` | `targetId, action, active` |
| `useTool`, `phrase`, `startEngine`, `horn`, `voteKick` | Aksi di dalam game |
| `chat` | `text` |
| `rtcSignal` | `targetSessionId, data`. Diteruskan hanya ke anggota armada yang sama |

| Server → klien | Kapan |
|---|---|
| `playerJoined`, `playerLeft`, `playerReconnected` | Perubahan anggota |
| `engineStalled`, `vehicleStuck`, `vehicleFreed`, `playerSwept` | Kejadian yang butuh suara dan efek |
| `phrase`, `chat`, `rtcSignal` | Komunikasi |
| `truckWarning`, `sectorReached`, `matchEnded` | Peringatan dan kemajuan |

## 8. REST API

Dasar: `/api/v1`, JSON, `Authorization: Bearer <token>` kecuali yang ditandai publik.

| Metode dan path | Fungsi |
|---|---|
| `POST /sessions` (publik) | Buat pemain tamu dari nama dan warna, kembalikan token |
| `GET /me`, `PATCH /me` | Lihat dan ubah nama, warna, jumlah main, bintang |
| `GET /rooms` | Daftar armada publik yang bisa dimasuki |
| `POST /rooms` | Buat armada, kembalikan kode dan reservasi kursi |
| `POST /rooms/{code}/join` | Masuk dengan kode, kembalikan reservasi kursi |
| `GET /config` (publik) | Data kendaraan, alat, peta, dan versi protokol |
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
| `run_players` | `run_id, player_id, name, stalls_helped, pushes_m, holes_found, times_swept` |

Tidak ada email, nomor telepon, atau lokasi. Pemain tamu yang tidak aktif 180 hari dihapus. Riwayat permainannya tetap ada tanpa kaitan ke pemain.

## 9. Frontend

**Layar:** Beranda, Buat/Masuk/Cari Armada, Pos Siaga, Permainan, Jeda (permainan tetap berjalan), Hasil, Papan Peringkat, Pengaturan, dan layar galat (WebGL tidak didukung, server tidak terjangkau, versi lama).

**Tata letak.** Layar ikut kebanjiran: beranda, lobi, dan hasil punya garis air yang tingginya berarti angka. Tiga benda nyata dipakai karena fungsinya: papan duga air untuk kedalaman, peta jalur halte untuk kemajuan, dan jadwal ronda untuk regu. Hasil disusun sebagai halaman komik dari kejadian yang benar-benar dialami regu. Rinciannya ada di [DESIGN.md](../DESIGN.md).

**Air dan cuaca**
- Permukaan air berupa mesh dengan shader: gelombang, pantulan sederhana, warna keruh cokelat, dan riak hujan.
- Jejak gelombang mengikuti kendaraan dan kaki pemain. Garis basah terlihat di dinding dan bodi kendaraan.
- Hujan memakai partikel instanced di sekitar kamera.
- Efek visual tidak memengaruhi fisika, jadi kualitas rendah tetap adil.

**Audio**
- Hujan, mesin normal/batuk/mogok, starter gagal, kecipak langkah, klakson, dan gema underpass.
- Suara mesin teman dan pusaran lubang diposisikan 3D, sehingga pemandu bisa mendengar arah lubang.
- Setiap isyarat suara penting punya padanan visual.

**Aset:** gaya low-poly dengan tekstur detail. Model memakai lisensi yang mengizinkan distribusi (CC0 atau buatan sendiri) dan dicatat di `ASSETS.md`.

**Yang bisa diambil dari game "Pulang Sebelum Subuh"** (disalin dan disesuaikan, tidak diimpor lintas proyek):

| Berkas | Dipakai untuk |
|---|---|
| `src/engine/audio.ts` | Buka kunci audio, panner HRTF, pemuatan klip dari manifest, generator derau |
| `src/engine/textures.ts` | Pola pembuatan tekstur PBR prosedural |
| `src/game/gameLoop.ts` | Joystick sentuh, pointer lock, dan tiga tingkat kualitas |
| `src/ui/styles.css` | Token warna dan font yang kontrasnya sudah diperiksa |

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
| Aksesibilitas | Teks untuk isyarat suara, ikon selain warna, opsi tekan sekali pengganti tahan, opsi kurangi guncangan kamera |
| Pemantauan | Jumlah ruang dan pemain, durasi tick, putus koneksi, dan galat klien tanpa data pribadi |

## 11. Deployment

Portal Dolanan sekarang hanya berkas statis di STB. Klien game ini ikut di-build dan di-deploy bersama portal lewat `scripts/deploy-stb.sh`, tetapi server realtime membutuhkan proses Node yang terus berjalan. Ada tiga hal yang bertambah:

1. **Folder server terpisah.** Skrip deploy portal menjalankan `rsync --delete` ke `/opt/apps/dolanan/public`, sehingga berkas server atau database yang ditaruh di sana **akan terhapus**. Server memakai folder sendiri, misalnya `/opt/apps/armada`, dengan skrip deploy sendiri.
2. **Reverse proxy** harus meneruskan `/api`, jalur matchmaking, dan koneksi WebSocket ke Node melalui HTTPS/WSS.
3. **Pengelola proses** dengan restart otomatis. Saat deploy, server berhenti menerima ruang baru dan menunggu permainan aktif selesai, paling lama 20 menit.

**Kapasitas.** Server berjalan di STB. Kemampuannya menjalankan fisika 10 ruang belum diketahui dan diukur di M0. Jika hasilnya di bawah sasaran, urutannya: turunkan simulasi ke 20 Hz, kurangi benda hanyut, lalu batasi jumlah ruang. Pemain yang datang saat penuh menerima `SERVER_FULL`, bukan permainan yang tersendat.

**Alamat game** mengikuti portal: `https://dolanan.kholilaziz.id/games/survival-armada-jakarta/`. Tautan undangan dibentuk dari pengaturan `PUBLIC_BASE_URL`, jadi alamat bisa diganti tanpa mengubah kode. M0 dan M1 cukup diuji di jaringan lokal. Obrolan suara (M2) harus diuji lewat alamat HTTPS atau localhost, karena browser hanya memberi izin mikrofon di sana.

**Relay suara.** TURN membutuhkan port yang bisa dijangkau dari internet. Jika STB berada di balik tunnel yang hanya meneruskan HTTP, relay harus ditaruh di tempat lain, atau pemain dengan jaringan ketat memakai teks dan roda perintah.

## 12. Prioritas dan tahapan

| Prioritas | Fitur |
|---|---|
| **P0** (rilis pertama) | Tamu, main sendirian, ikut teman lewat tautan kapan saja, nama di atas kepala, lobi 3D, sinkronisasi pemain, sambung ulang, 4 kendaraan, meter basah, dorong/tarik/angkat, lubang, tongkat dan penanda, roda perintah, obrolan teks, obrolan suara di armada privat, bisukan pemain, 3 sektor, hasil, kontrol ponsel |
| **P1** | Cari Armada publik, papan peringkat, ombak truk, latihan di Pondok Karya, banjir kiriman (hujan reda, air tetap naik) |
| **P2** | Misi warga (mengantar nenek, menyelamatkan kulkas atau kucing), kabel listrik jatuh, peta baru, suara di armada publik (lewat relay), kosmetik |

| Tahap | Hasil | Selesai jika |
|---|---|---|
| **M0. Uji risiko** | Dua browser saling melihat, satu motor kotak, air naik, dorong bersama | MP-1 dan MP-4 lulus. Uji beban di STB selesai dan batas jumlah ruang ditetapkan |
| **M1. Pondok Karya bisa dimainkan** | Lobi, motor + SUV, meter basah, lubang, tongkat, roda perintah, obrolan teks, dan sambung ulang | Tim yang belum pernah main bisa menyelesaikan Pondok Karya tanpa dijelaskan |
| **M2. Rute penuh** | Underpass Mampang, Rasuna Said, gerobak, perahu, arus, obrolan suara, dan layar hasil | MP-8 lulus. Sendirian maupun 2, 3, dan 4 orang sama-sama bisa menang. Rata-rata durasi 12–16 menit |
| **M3. Siap rilis** | Seni final, audio, ponsel, pengaturan, dan pemantauan | Semua target bagian 10 lulus |
| **M4. Setelah rilis** | Fitur P1 | Diprioritaskan dari hasil uji main |

M0 menentukan segalanya. Kalau mendorong bersama belum terasa enak dengan kotak polos, seni tidak akan menolongnya.

## 13. Pengujian dan ukuran keberhasilan

**Tes otomatis:** rumus meter basah, batas kedalaman tiap kendaraan, aturan tenaga, jaminan jalur aman untuk 1.000 seed, dan alur masuk/putus/sambung ulang dengan klien bot.

**Tes manual tiap tahap:** 2 desktop + 2 ponsel, serta jaringan yang diperlambat (150 ms, loss 2%).

| Ukuran | Target awal |
|---|---|
| Pemain dari tautan undangan yang berhasil masuk lobi | ≥ 90% |
| Permainan yang dimulai lalu dimainkan sampai layar hasil | ≥ 70% |
| Tingkat kemenangan percobaan pertama | 30–50% |
| Tim yang memilih "Main lagi" | ≥ 40% |
| Pemain yang melakukan minimal 2 tugas berbeda dalam satu permainan | ≥ 80% |

Ukuran terakhir paling penting, karena menunjukkan apakah kerja samanya benar-benar terjadi.

### Risiko

| Risiko | Penanganan |
|---|---|
| Dorong bersama terasa lengket atau meleset karena latensi | Diuji pertama di M0. Cadangan: gerak dorong disederhanakan mengikuti jalur |
| STB tidak kuat | Uji beban di M0, lalu langkah kapasitas di bagian 11 |
| Suara gagal tersambung di sebagian jaringan seluler | Relay TURN, dan permainan selalu bisa diselesaikan dengan roda perintah |
| Obrolan dipakai untuk mengganggu | Bisukan per pemain, filter kata, batas pesan, dan suara hanya di armada privat |
| Pemandu terasa membosankan | Beri tanda suara, pusaran, dan poin "lubang ditemukan". Amati di uji main M1 |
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
