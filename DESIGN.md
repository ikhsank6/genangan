# Arah desain: komik hujan

Dipilih pemilik proyek pada 24 Desember 2026. Awalnya "spanduk warung tenda", lalu tata letaknya diganti menjadi gaya game anime Jepang. Cat, warna, dan bahasa spanduk tetap. Kartu kain putih di tengah layar tidak dipakai lagi.

**Pembacaan desain:** game co-op browser untuk kelompok teman 15–35 tahun, ditata seperti layar game anime: tokoh dan kendaraan 3D besar di layar, bidang teks dipotong miring, dan garis air yang naik.
Dial: ENERGY 3 / RHYTHM 3 / MOTION 2. Khusus HUD saat bermain: ENERGY 2, karena pemain sedang membaca kedalaman air.

## Dua motif

1. **Potongan searah hujan.** Semua bidang miring dipotong 10° dari tegak, condong ke kanan atas (`/`), sama dengan arah jatuh hujan di adegan. Hanya satu sudut di seluruh game. Bidang bisa menjorok keluar tepi layar.
2. **Garis air.** Garis bergelombang yang memotong gambar atau huruf. Bagian di bawahnya terendam: warnanya berubah menjadi air dan bergeser sedikit. Selalu berarti jumlah: kedalaman di pengukur, persen di layar muat, kemajuan di aksi tahan. Satu-satunya pemakaian tanpa angka adalah nama game di beranda.

Yang membuatnya milik Jakarta: umbul-umbul (spanduk tegak di tiang bambu) menggantikan teks tegak huruf Jepang, dan kata bunyi memakai kata kita sendiri: Mogok, Bruk, Byur, Gubrak.
Tidak meniru game tertentu. Hindari kombinasi merah-hitam-putih dengan huruf guntingan, dan hindari tulisan Jepang sebagai hiasan.

## Warna

| Nama | Hex | Peran | Alasan |
|---|---|---|---|
| Kain | `#f1f4ee` | Teks di atas biru, bidang terang | Kain putih yang terkena cahaya hujan, bukan krem |
| Biru cat | `#17357a` | Bidang, teks di atas kain | Cat huruf paling umum di spanduk, kontras tinggi di kain |
| Biru tua | `#0e2352` | Bayangan keras, bidang di atas adegan terang | Turunan biru cat |
| Merah cat | `#bf1f1c` | Nama game, bahaya | Cat huruf utama nama warung |
| Kuning lampu | `#ffc52e` | Aksen tunggal | Lampu petromaks. Hanya untuk aksi utama dan nilai yang harus dilihat sekarang |

Air di pengukur memakai `#7fa3e0`. Tema tetap, tanpa pilihan terang/gelap. Warna jas hujan pemain adalah data identitas: dipakai di bingkai wajah dan pelat nama, bukan bagian palet.

## Huruf

- **Plus Jakarta Sans** untuk semua teks, dipilih pemilik proyek. Dibuat untuk identitas kota Jakarta, jadi cocok dengan tempat ceritanya.
- Satu keluarga, dibedakan lewat bobot dan ukuran yang berjauhan: 800 berukuran sangat besar untuk satu kata utama di tiap layar, 600 untuk tombol dan nilai, 500 untuk teks biasa.
- Kata utama boleh dimiringkan 10° bersama bidangnya. Teks yang dibaca dan isian tetap tegak.
- Angka memakai `tabular-nums`. Font disimpan di proyek (lisensi OFL).

## Tata letak

Adegan 3D selalu memenuhi layar dan terlihat minimal 55% di layar 1280 × 720. Tidak ada panel di tengah layar, tidak ada kisi kartu yang ukurannya sama, dan tidak ada kotak berisi kotak.

### Beranda

```text
Banjir                                   (tokoh pemain memakai ponco
   Jakarta   ~~garis air~~                warna pilihan, berdiri di air
Survival Armada                           di samping motor, menghadap kamera)

/ Nama kamu ______________ /
/ ◆ ◆ ◆ ◆ ◆ ◆  Biru /
/▓▓▓▓ Buat armada ▓▓▓▓▓▓▓▓▓/        <- menjorok dari tepi kiri, paling besar
  /▓ Kode K7RM2X ▓▓ Masuk /
    / Pengaturan /
Ini hanya permainan. ...
```

- Nama game dua baris sangat besar di kiri atas, baris kedua masuk ke kanan mengikuti kemiringan. Separuh bawah "Jakarta" terendam garis air.
- Menu berupa bilah yang keluar dari tepi kiri, bertangga mengikuti kemiringan, makin ke bawah makin kecil sesuai kepentingan.
- Mengganti warna jas hujan langsung mengganti ponco tokoh 3D di kanan. Daftar empat kendaraan pindah ke lobi.

### Lobi

```text
Kode MQL96X  Salin  Bagikan                              Peta  Menu  Keluar
/ Kendaraan / Alat / Bengkel /
/▓ Motor ▓▓/                                        Motor        <- sangat besar,
 / Mobil /             (tokoh dan kendaraan          Bebek lawas    di belakang model
  / Gerobak /           pilihan, 3D, besar)          Batas air ▰▰▰▱▱ 0,30 m
   / Perahu karet /                                  Laju      ▰▰▰▰▱
    / Menumpang /                                    Kelebihan. Kekurangan.
                 / gaya / gaya / gaya / gaya /
[/wajah Uji Satu, siap/][/wajah/][/Ajak teman/][/Ajak teman/]   /▓ Siap ▓/ Berangkat /
```

- Layar pilih kendaraan, bukan formulir: nama kendaraan sangat besar di belakang model 3D-nya, dan angka asli dari `VEHICLES`.
- Regu di bawah selalu empat bingkai miring berisi wajah 3D. Bingkai kosong adalah tombol "Ajak teman" yang menyalin tautan.
- "Jalan-jalan" menyembunyikan semua pilihan dan mengembalikan kamera ke belakang pemain.

### Bermain

```text
/ 1  Komplek Tirta Asri /  Titipan 0/7, Rp0          00:04  Air +1 cm/mnt  Peta  Menu
                                                                                |umbul|
                                                                                | rute|
                        (potongan kejadian, sebentar)                           |     |


/wajah/ Uji Satu                 / E  Naik dan menyetir /          (kendaraan tampak samping,
/wajah/ Rani, mogok              / 1 Tongkat / 2 Penanda /          garis air naik ke knalpot)
                                                                    33 km/jam   Gas ▰▰▰▱
```

- **Pengukur air = gambar kendaraan dari samping** dengan garis air pada tinggi yang benar dan tanda di knalpot. Saat berjalan kaki, gambarnya tubuh pemain. Ini yang paling besar di HUD. Laju, gas, dan basah menempel di sini, tidak di panel lain.
- Rute berupa umbul-umbul tegak di tepi kanan: bawah = Pos Siaga, atas = flyover, dengan tanda tiap pemain.
- Regu berupa wajah dalam bingkai miring di kiri bawah. Wajahnya ikut panik saat pemiliknya mogok, tersangkut, atau hanyut, dan selalu ditemani kata.
- Aksi muncul di bawah tokoh, bukan di sudut.
- **Potongan kejadian:** bidang miring menyapu dari kanan berisi wajah dan satu kata bunyi (Mogok, Bruk, Byur, Gubrak) serta nama. Tinggi paling banyak 120 px, di antara 14% dan 34% tinggi layar, 1,4 detik, satu setiap kali, tidak menghalangi klik, dan tidak pernah menutup tokoh. Jenis yang sama paling cepat muncul lagi setelah 8 detik.
- **Kartu babak** saat masuk sektor baru: angka babak sangat besar di belakang nama sektor, 2 detik, di sepertiga atas.
- Hitung mundur: angka memenuhi tinggi layar, dipotong garis air yang turun.

### Hasil

- Kata utama sangat besar menurut hasilnya, regu berdiri 3D di depan kamera, dan tiap pemain mendapat bidang miring dengan satu gelar dari catatan aslinya (paling banyak mendorong, menemukan lubang, mengantar, membantu mogok). Tanpa catatan, tanpa gelar.
- Rincian skor, titipan, dan tabel kerja tim ada di bawahnya dan bisa digulir.

### HP

- Tegak 390 px: nama game di atas, tokoh di tengah, bilah menu menempel di bawah selebar layar. Lobi: model di atas, jenis kendaraan menjadi baris yang bisa digeser, rincian di bawahnya, tombol siap selalu terlihat.
- Saat bermain, pengukur air pindah ke tengah atas dan regu tinggal wajahnya, supaya dua ibu jari bebas.

## Bentuk dan gerak

- Bidang miring bersudut tajam. Isian teks tegak bersudut 4 px supaya jelas bisa diisi. Tidak ada bentuk pil.
- Bayangan hanya berupa potongan keras biru tua yang digeser, tanpa blur, dan hanya di bawah aksi utama serta kata utama. Tanpa kaca buram dan tanpa pendar.
- Garis fokus mengikuti bentuk miringnya, bukan terpotong olehnya.
- Pembuka layar: bilah masuk bergiliran sepanjang arah hujan, seluruhnya selesai dalam 450 ms. Selain itu gerak hanya jawaban atas tindakan atau kejadian. Garis air bergerak pelan. Semua gerak diganti tampil langsung pada `prefers-reduced-motion`.

## Yang tetap berlaku di HUD

- Teks selalu di atas bidang pekat, tidak langsung di atas adegan. Pengecualian: kata sangat besar dengan garis tepi.
- Kuning hanya untuk nilai yang butuh tindakan sekarang. Bahaya selalu disertai kata, tidak hanya warna.
- Ikon hanya untuk status yang harus terbaca dari jauh. Sisanya kata.

## Dunia 3D: anime cel-shading

- Cahaya bertingkat tiga (`client/world/toon.ts`), garis tepi biru tinta `#1a1838`, warna jenuh. Hujan tidak berarti abu-abu: senja biru, merah muda, dan jingga, lalu malam nila.
- Sumber warna di jalan: etalase minimarket, papan neon, spanduk pecel lele, dan lampu rem. Semuanya memantul memanjang di air. Nama toko fiktif.
- Karakter bertubuh ramping dengan tangan dan kaki besar: ponco plastik tembus pandang sewarna pilihan pemain, celana digulung, sandal jepit, sebagian memakai helm ojek tanpa merek.
- Bahasa komikal: asap hitam berbentuk simbol saat mogok, garis biru di dahi saat panik, garis kecepatan saat perahu terbawa arus. Semua efek punya arti di permainan. Garis kecepatan mati pada `prefers-reduced-motion`.
- Model motor dan mobil mengikuti bentuk yang umum di Jakarta, tanpa logo dan nama produk.

## Gambar

Semua gambar di menu dan HUD berasal dari model 3D di dalam game: potret kendaraan, tampak samping untuk pengukur air, dan wajah pemain. Tidak ada logo: nama game ditulis sebagai teks.

## Bahasa

Bahasa Indonesia sehari-hari, kalimat pendek, menyebut tindakan yang terjadi. Tombol "Berangkat", bukan "Mulai". Humor datang dari situasi, tidak pernah dari korban banjir.
