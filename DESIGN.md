# Arah desain: spanduk warung tenda

Dipilih pemilik proyek pada 24 Desember 2026. Berlaku untuk menu, lobi, HUD, dan layar hasil.

**Pembacaan desain:** game co-op browser untuk kelompok teman 15–35 tahun, bergaya spanduk kain kaki lima yang digantung di bawah hujan.
Dial: ENERGY 3 / RHYTHM 2 / MOTION 2. Khusus HUD saat bermain: ENERGY 1, karena pemain sedang membaca kedalaman air, bukan spanduk.

## Motif

Kain spanduk yang diikat tali di sudutnya dan melendut di tengah. Isinya mengikuti kebiasaan spanduk asli: nama warung besar, lalu "Sedia" dan daftar menunya. Di sini menunya adalah kendaraan. Motif ini hanya dipakai di layar menu, lobi, dan hasil. Satu layar satu spanduk.

## Warna

| Nama | Hex | Peran | Alasan |
|---|---|---|---|
| Kain | `#f1f4ee` | Latar spanduk | Kain putih yang terkena cahaya hujan, bukan krem |
| Biru cat | `#17357a` | Teks, garis, panel HUD | Cat huruf paling umum di spanduk, kontras tinggi di kain |
| Merah cat | `#bf1f1c` | Judul, bahaya | Cat huruf utama nama warung |
| Kuning lampu | `#ffc52e` | Aksen tunggal | Lampu petromaks. Hanya untuk aksi utama dan nilai yang harus dilihat sekarang |

Tema tetap, tanpa pilihan terang/gelap: spanduk selalu terang di depan adegan 3D yang gelap, sama seperti warung tenda di malam hari. Warna jas hujan pemain adalah data identitas, bukan bagian palet.

## Huruf

- **Plus Jakarta Sans** untuk semua teks, dipilih pemilik proyek. Dibuat untuk identitas kota Jakarta, jadi cocok dengan tempat ceritanya.
- Satu keluarga, dibedakan lewat bobot: 800 untuk judul dan nama kendaraan, 600 untuk tombol dan nilai HUD, 500 untuk teks biasa.
- Angka HUD memakai `tabular-nums` supaya tidak bergeser saat berubah.
- Font disimpan di proyek (lisensi OFL), tidak diambil dari server luar.
- Judul memakai huruf merah dengan bayangan keras biru tanpa blur, meniru dua lapis cat spanduk. Hanya satu judul per layar.

## Bentuk dan gerak

- Kain bersudut tajam dengan lendutan. Tombol bersudut 6 px seperti papan cat. Tidak ada bentuk pil.
- Satu bayangan: di bawah kain, karena kainnya tergantung di depan adegan.
- Satu gerakan pembuka: spanduk jatuh dan mengencang 450 ms. Selain itu gerak hanya sebagai jawaban atas tindakan pemain. Semua mati pada `prefers-reduced-motion`.

## HUD

- Panel biru cat pekat dengan teks kain, tanpa blur dan tanpa hiasan spanduk.
- Kuning hanya untuk nilai yang butuh tindakan sekarang. Bahaya selalu disertai kata, tidak hanya warna.
- Ikon hanya untuk status yang harus terbaca dari jauh. Sisanya kata.

## Dunia 3D: anime cel-shading

Ditambahkan atas permintaan pemilik proyek pada 24 Desember 2026. Berlaku untuk adegan 3D saja. Menu, lobi, dan HUD tetap memakai spanduk dan panel biru cat di atas.

- Cahaya bertingkat tiga (`client/world/toon.ts`), garis tepi biru tinta `#1a1838`, warna jenuh. Hujan tidak berarti abu-abu: senja biru, merah muda, dan jingga, lalu malam nila.
- Sumber warna di jalan: etalase minimarket, papan neon, spanduk pecel lele, dan lampu rem. Semuanya memantul memanjang di air. Nama toko fiktif.
- Karakter bertubuh ramping dengan tangan dan kaki besar: ponco plastik tembus pandang sewarna pilihan pemain, celana digulung, sandal jepit, sebagian memakai helm ojek tanpa merek.
- Bahasa komikal: asap hitam berbentuk simbol saat mogok, garis biru di dahi saat panik, garis kecepatan saat perahu terbawa arus. Semua efek punya arti di permainan, tidak ada yang sekadar hiasan. Garis kecepatan mati pada `prefers-reduced-motion`.
- Model motor mengikuti bentuk motor yang umum di Jakarta, tanpa logo dan nama produk.

## Gambar

Gambar kendaraan di menu adalah potret langsung dari model 3D di dalam game. Tidak ada logo: nama game ditulis sebagai teks.

## Bahasa

Bahasa Indonesia sehari-hari, kalimat pendek, menyebut tindakan yang terjadi. Tombol "Berangkat", bukan "Mulai". Humor datang dari situasi, tidak pernah dari korban banjir.
