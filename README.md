# OTW! Terjang Banjir

Game arcade santai di browser. Pilih misi, warga, dan kendaraan, lalu terobos banjir sampai ke tujuan: Flyover Kuningan, Jalan Prapanca di Kemang, atau Halte Damai di Daan Mogot. Tiap misi satu tujuan, tetapi jalannya bercabang, jadi kamu boleh lewat jalan besar atau gang mana pun. Cari jalur dangkal, selip di antara mobil macet, dan sambar titipan di jalan. Gasnya jalan sendiri, kamu tinggal belok dan mengerem. Kalau motormu mogok, ketuk tombolnya sampai hidup lagi. Dimainkan sendiri, dan sampai tiga orang lain bisa bergabung kapan saja untuk saling bantu. Satu permainan sekitar 3 sampai 6 menit.

Ini hanya permainan, bukan info banjir. Di dunia nyata, jangan menerobos banjir.

Klien menggambar dengan Canvas 2D, tanpa WebGL. Server memakai Node.js dan Colyseus, dan semua hasil permainan diputuskan di server.

## Menjalankan

Butuh Node.js 22.13 atau lebih baru.

```bash
npm install
npm run dev
```

Buka http://localhost:5173. Server game berjalan di port 2567. Dalam mode ini satu orang sudah bisa berangkat.

Untuk mencoba berdua di satu komputer, buka tautan undangan di jendela penyamaran.

### Main dari HP di Wi-Fi yang sama

```bash
npm run dev -- --lan
```

Buka alamat yang muncul di terminal, misalnya `http://192.168.1.10:5173`.

Mikrofon tidak bisa dipakai lewat alamat itu, karena browser hanya mengizinkannya di HTTPS atau `localhost`. Teks dan roda perintah tetap jalan. HP Android yang tersambung kabel USB bisa memakai `localhost`:

```bash
adb reverse tcp:5173 tcp:5173
```

Lalu buka `http://localhost:5173` di HP.

## Kontrol

| Aksi | Komputer | HP |
|---|---|---|
| Belok | `A`, `D` atau panah | Joystick di kiri |
| Rem | `Spasi` | Tombol di kanan |
| Hidupkan mesin, bantu teman | `Spasi`, diketuk berulang | Tombol yang sama |
| Roda perintah | Tahan `Q`, lalu arahkan atau tekan `1` sampai `8` | Tombol perintah |
| Obrolan teks | `Enter` | Tombol obrolan |
| Bicara | Tahan `V` | Tahan tombol mik |
| Peta | `M` | Tombol peta |
| Menu | `Esc` | Ikon menu |

## Suara

Rekaman ada di `client/sounds/` dan baru diunduh setelah ketukan pertama. Jika ada yang gagal dimuat, suara sintesis menggantikannya. Asal rekaman dan catatan lisensinya ada di [ASSETS.md](ASSETS.md).

Obrolan suara hanya ada di ruang privat. Suara dikirim langsung antar browser dan server hanya memperkenalkan mereka. Suara teman mengecil menurut jarak dan bergema di underpass.

Halaman uji suara tersedia di http://localhost:5173/dev/audio.html selama `npm run dev`.

## Pemeriksaan

```bash
npm run typecheck
npm test                              # sekitar 15 detik
npm run loadtest -w server -- 10 20   # 10 ruang selama 20 detik
```

Gambar kendaraan dan orang sudah jadi di `client/gambar/`. Asalnya model 3D di `art/`. Untuk membuatnya ulang:

1. `npm run model` membangun model ke `art/models/`. Butuh Blender 5. `npx tsx art/ekspor.ts orang` hanya membangun orang.
2. Buka http://localhost:5173/dev/foto.html, periksa hasil potretnya, lalu tekan "Simpan ke client/gambar".

## Pengaturan server

Contoh lengkapnya ada di [deploy/env.example](deploy/env.example).

| Nama | Bawaan | Kegunaan |
|---|---|---|
| `HOST`, `PORT` | `127.0.0.1`, `2567` | Alamat server mendengarkan |
| `PUBLIC_BASE_URL` | `http://localhost:5173` | Alamat game untuk tautan undangan dan pemeriksaan asal koneksi |
| `ALLOWED_ORIGINS` | kosong | Asal tambahan yang boleh tersambung, dipisah koma |
| `DB_PATH` | `armada.db` | Berkas SQLite untuk sesi dan hasil |
| `MAX_ROOMS` | `10` | Jumlah ruang sekaligus |
| `ROOMS_PER_IP` | `4` | Ruang per alamat |
| `CLIENT_IP_HEADER` | kosong | Header alamat pemain. Isi hanya jika proxy menimpanya |
| `TURN_URL`, `TURN_SECRET` | kosong | Relay suara, lihat di bawah |

Dua pengaturan dipakai saat membangun atau menjalankan klien: `BASE_PATH` untuk folder tempat klien dipasang, dan `ARMADA_SERVER` untuk alamat server game yang dituju Vite.

## Membangun

```bash
npm run build
```

Klien ada di `dist/`, server ada di `server/dist/index.js`. Server membutuhkan paket npm saat berjalan:

```bash
npm ci --omit=dev -w server
npm start -w server
```

## Memasang

Klien dan server dipasang terpisah. Portal dikirim dengan `rsync --delete`, jadi server yang ditaruh di folder portal akan terhapus.

### 1. Klien di dalam portal

```bash
BASE_PATH=/games/survival-armada-jakarta/ npm run build
```

Salin isi `dist/` ke folder `games/survival-armada-jakarta/` di sumber portal, lalu kirim portal seperti biasa. `BASE_PATH` harus diawali dan diakhiri garis miring.

Jika portal menampilkan game di dalam `iframe`, tambahkan `allow="microphone; autoplay; fullscreen"`.

### 2. Server, sekali saja di awal

Di mesin tujuan:

```bash
sudo useradd --system --home /var/lib/armada --shell /usr/sbin/nologin armada
sudo mkdir -p /opt/apps/armada /etc/armada
sudo chown "$USER" /opt/apps/armada
```

1. Salin `deploy/env.example` ke `/etc/armada/armada.env`, isi, lalu jalankan `sudo chown root:armada` dan `sudo chmod 640` pada berkas itu.
2. Salin `deploy/armada.service` ke `/etc/systemd/system/`, lalu jalankan `sudo systemctl daemon-reload` dan `sudo systemctl enable armada`. Sesuaikan `ExecStart` jika Node.js tidak ada di `/usr/bin/node`.
3. Pasang isi `deploy/nginx-armada.conf`. Catatan di awal berkas itu menjelaskan cara menggabungkannya dengan blok `server` portal. Periksa dengan `sudo nginx -t` sebelum memuat ulang.
4. Pengguna SSH perlu izin `sudo` tanpa kata sandi untuk `systemctl restart --no-block armada`.

Jika mesin berada di balik tunnel, aktifkan `set_real_ip_from` dan `real_ip_header` di konfigurasi nginx. Tanpa itu semua pemain terhitung satu alamat dan cepat terkena batas.

### 3. Mengirim server

```bash
ARMADA_HOST=pengguna@alamat deploy/deploy-server.sh              # menampilkan rencana saja
ARMADA_HOST=pengguna@alamat deploy/deploy-server.sh --jalankan   # mengirim
```

Setiap kiriman masuk ke folder baru di `/opt/apps/armada/releases/`. Setelah itu server lama menolak ruang baru dan menunggu permainan aktif selesai, paling lama 20 menit, sebelum versi baru menyala. Tiga rilis terakhir disimpan. Untuk kembali, arahkan `current` ke rilis lama lalu restart layanan.

Periksa dengan `curl http://127.0.0.1:2567/api/v1/healthz` di mesin tujuan.

### 4. Relay suara (coturn)

Tanpa relay, obrolan suara biasanya hanya tersambung jika pemain berada di jaringan yang sama. Contoh `/etc/turnserver.conf`:

```text
listening-port=3478
min-port=49160
max-port=49260
fingerprint
use-auth-secret
static-auth-secret=ISI_SAMA_DENGAN_TURN_SECRET
realm=turn.contoh.id
user-quota=12
total-quota=120
no-cli
no-multicast-peers
denied-peer-ip=0.0.0.0-0.255.255.255
denied-peer-ip=10.0.0.0-10.255.255.255
denied-peer-ip=100.64.0.0-100.127.255.255
denied-peer-ip=127.0.0.0-127.255.255.255
denied-peer-ip=169.254.0.0-169.254.255.255
denied-peer-ip=172.16.0.0-172.31.255.255
denied-peer-ip=192.168.0.0-192.168.255.255
```

Baris `denied-peer-ip` mencegah relay dipakai untuk menjangkau jaringan rumah. Tambahkan `external-ip` jika mesinnya di belakang NAT.

Port 3478 (UDP dan TCP) dan 49160 sampai 49260 (UDP) harus bisa dijangkau dari internet. Tunnel yang hanya meneruskan HTTP tidak cukup, jadi relay perlu ditaruh di mesin lain. Server game membuat kata sandi relay yang berlaku 4 jam untuk setiap pemain, dan `TURN_SECRET` tidak pernah dikirim ke browser.

## Yang belum diuji

- Beban 10 ruang di STB.
- Bermain dengan latensi 100 ms.
- Suara antar jaringan yang berbeda dan lewat coturn. Yang sudah diuji hanya beberapa browser di satu komputer dengan mikrofon tiruan.
- Suara di Safari iOS.
- `adb reverse` untuk mikrofon di HP Android.
- Konfigurasi nginx, layanan systemd, dan skrip pengiriman di mesin sungguhan.

## Struktur

```text
shared/   Aturan permainan yang dipakai server dan klien
server/   Server game
client/   Tampilan, suara, dan kontrol
art/      Bentuk dasar model, skrip Blender, dan studio potret
deploy/   Contoh konfigurasi dan skrip pengiriman
dev/      Halaman uji, tidak ikut dibangun
docs/     gameplay.md: cara main, aturan, cerita, dan sumbernya
```

Panduan mengubah kode ada di [AGENTS.md](AGENTS.md), arah visual di [DESIGN.md](DESIGN.md).
