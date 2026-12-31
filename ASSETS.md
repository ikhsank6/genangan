# Aset

Semua aset disimpan di repo ini atau dipasang lewat npm. Klien tidak mengunduh apa pun dari pihak ketiga.

## Huruf

| Nama | Sumber | Lisensi |
|---|---|---|
| Plus Jakarta Sans | Paket npm `@fontsource-variable/plus-jakarta-sans`, dari https://github.com/tokotype/PlusJakartaSans | SIL Open Font License 1.1. Copyright 2020 The Plus Jakarta Sans Project Authors |

## Rekaman suara

**Periksa lisensinya sebelum rilis.** Berkas di `client/sounds/` dibuat dengan ElevenLabs pada 24 Desember 2026 dari akun paket gratis. Ketentuan paket gratis soal atribusi dan pemakaian nonkomersial perlu diperiksa pemilik proyek sebelum game ini dirilis.

| Berkas | Isi | Model |
|---|---|---|
| `hujan`, `petir`, `arus`, `pusaran` | Cuaca dan air | `eleven_text_to_sound_v2` |
| `motor`, `mobil`, `starter`, `starterGagal`, `mogok`, `klakson` | Kendaraan | `eleven_text_to_sound_v2` |
| `langkah`, `cebur`, `terperosok`, `terbalik`, `tergelincir`, `bocor`, `tusuk`, `ambil`, `antar`, `meong` | Gerak dan kejadian | `eleven_text_to_sound_v2` |
| `frasa0-0` sampai `frasa7-1` | Delapan frasa cepat, masing-masing dua suara. Angka pertama mengikuti urutan `PHRASES` | `eleven_flash_v2_5` |

Rekaman dipotong, disamakan kerasnya, dan disambung ujungnya oleh `client/audio.ts` saat dimuat. Berkas aslinya tidak diubah.

Jika rekaman harus dilepas, hapus berkasnya dari `client/sounds/`. Permainan otomatis memakai suara sintesis.

## Dibuat di repo ini

| Aset | Letak |
|---|---|
| Bentuk dasar kendaraan dan orang, dihaluskan di Blender lewat `npm run model` | `art/`, hasilnya di `art/models/` |
| Foto model beserta letak lampu, dibuat dengan `art/foto.ts` lewat `dev/foto.html` | `client/gambar/lembar.webp`, `client/gambar/lembar.json`, `client/gambar/wajah.webp`, `client/gambar/tokoh/` |
| Jalan, bangunan, warga, benda, dan efek | `client/jalan/` |
| Ikon dan gambar kendaraan di menu | `client/ui/icons.ts`, `client/ui/portraits.ts` |
| Skema peta Jakarta, bentuk perkiraan dan bukan data survei | `client/ui/map-data.ts` |
| Suara sintesis | `client/audio.ts` |

## Tekstur lingkungan

Gambar asli dibuat dengan ImageGen bawaan OpenAI, disimpan sebagai WebP lokal dan dipotong per bidang oleh `client/jalan/gambar.ts`.

| Berkas di `client/gambar/` | Arahan gambar |
|---|---|
| `tepi-jalan.webp` | Dua kolom dan tiga baris. Baliho fiktif Kopi Malam dan Si Oren di atas empat fasad ruko Jakarta saat senja. Warung nasi, bengkel motor, toko serba ada dan fotokopi. |
| `bangunan.webp` | Empat tampak depan tanpa perspektif, dengan cahaya senja yang sama. Kaca gedung kantor, beton bercak hujan dan dua rumah dua lantai. |
| `pohon.webp` | Dua pohon peneduh dan satu kelapa pada latar transparan. Cahaya mendung dan warna daun hijau tua. |
