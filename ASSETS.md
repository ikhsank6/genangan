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
| Bentuk dasar kendaraan dan orang, dihaluskan di Blender lewat `npm run model` | `art/`, hasilnya di `client/models/` |
| Jalan, bangunan, warga, benda, dan efek | `client/world/` |
| Ikon dan gambar kendaraan di menu | `client/ui/icons.ts`, `client/ui/portraits.ts` |
| Skema peta Jakarta, bentuk perkiraan dan bukan data survei | `client/ui/map-data.ts` |
| Suara sintesis | `client/audio.ts` |
