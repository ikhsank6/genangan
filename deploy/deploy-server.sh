#!/usr/bin/env bash
# Mengirim server game ke mesin tujuan. Klien statis tidak dikirim dari sini, karena ikut portal.
#
#   ARMADA_HOST=pengguna@alamat deploy/deploy-server.sh              # hanya menampilkan rencana
#   ARMADA_HOST=pengguna@alamat deploy/deploy-server.sh --jalankan   # benar-benar mengirim
#
# Pilihan: ARMADA_PATH (/opt/apps/armada), ARMADA_SERVICE (armada), ARMADA_SSH_PORT (22),
#          PORTAL_PATH (/opt/apps/dolanan, folder yang tidak boleh disentuh).
set -euo pipefail

host="${ARMADA_HOST:-}"
path="${ARMADA_PATH:-/opt/apps/armada}"
service="${ARMADA_SERVICE:-armada}"
port="${ARMADA_SSH_PORT:-22}"
portal="${PORTAL_PATH:-/opt/apps/dolanan}"
run=0

stop() { echo "Dibatalkan: $*" >&2; exit 1; }

for arg in "$@"; do
  case "$arg" in
    --jalankan) run=1 ;;
    -h|--help) sed -n '2,9p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) stop "pilihan tidak dikenal: $arg" ;;
  esac
done

# Nilai ini dipakai di perintah jarak jauh, jadi hurufnya dibatasi.
[[ -n "$host" ]] || stop "ARMADA_HOST belum diisi, contoh: ARMADA_HOST=pengguna@alamat"
[[ "$host" =~ ^[A-Za-z0-9][A-Za-z0-9._@-]*$ ]] || stop "ARMADA_HOST berisi huruf yang tidak diizinkan"
[[ "$service" =~ ^[A-Za-z0-9][A-Za-z0-9._-]*$ ]] || stop "ARMADA_SERVICE berisi huruf yang tidak diizinkan"
[[ "$port" =~ ^[0-9]{1,5}$ ]] || stop "ARMADA_SSH_PORT harus angka"
for p in "$path" "$portal"; do
  [[ "$p" =~ ^(/[A-Za-z0-9_-][A-Za-z0-9._-]*)+$ ]] || stop "folder harus alamat lengkap tanpa '..', spasi, atau garis miring di akhir: $p"
done
[[ "$path" =~ ^/[^/]+/[^/]+/[^/]+ ]] || stop "ARMADA_PATH terlalu dekat ke akar disk: $path"
case "$path/" in
  /etc/*|/usr/*|/bin/*|/sbin/*|/lib/*|/boot/*|/dev/*|/proc/*|/sys/*|/run/*|/root/*|/var/www/*) stop "ARMADA_PATH ada di folder sistem: $path" ;;
esac
# Portal dikirim dengan rsync --delete. Server yang ditaruh di sana akan terhapus, begitu juga sebaliknya.
case "$path/" in "$portal"/*) stop "ARMADA_PATH ada di dalam folder portal: $path" ;; esac
case "$portal/" in "$path"/*) stop "ARMADA_PATH memuat folder portal: $path" ;; esac

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
id="$(date -u +%Y%m%d%H%M%S)"
release="$path/releases/$id"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

echo "Membangun server..."
cd "$root"
npm run typecheck -w server
npx esbuild server/src/index.ts --bundle --platform=node --format=esm --target=node22 \
  --packages=external --outfile="$work/server/dist/index.js"
cp package.json package-lock.json "$work/"
cp server/package.json "$work/server/"

# Dijalankan di mesin tujuan. Rilis baru dipasang lengkap dulu, baru "current" dipindahkan.
remote='
set -euo pipefail
path="$1"; id="$2"; service="$3"
cd "$path/releases/$id"
node -e "const [a, b] = process.versions.node.split(\".\").map(Number); if (a < 22 || (a === 22 && b < 13)) { console.error(\"Butuh Node.js 22.13 atau lebih baru, yang terpasang \" + process.version); process.exit(1); }"
npm ci --omit=dev -w server --no-audit --no-fund
chmod -R a+rX .
ln -s "releases/$id" "$path/current.baru"
mv -T "$path/current.baru" "$path/current"
sudo -n systemctl restart --no-block "$service"
# Tiga rilis terakhir disimpan untuk kembali ke versi sebelumnya.
cd "$path/releases"
ls -1 | grep -E "^[0-9]{14}$" | sort -r | tail -n +4 | while read -r old; do rm -rf -- "./$old"; done
'

echo
echo "Tujuan  : $host:$release (port SSH $port)"
echo "Layanan : $service"
echo "Isi     :"
(cd "$work" && find . -type f | sort | sed 's/^/  /')

if [[ "$run" -ne 1 ]]; then
  echo
  echo "Belum ada yang dikirim. Langkah di mesin tujuan nanti:"
  printf '%s\n' "$remote" | sed 's/^/  /'
  echo "Tambahkan --jalankan untuk mengirim."
  exit 0
fi

ssh -p "$port" -- "$host" "mkdir -p '$release'"
rsync -rlt -e "ssh -p $port" "$work/" "$host:$release/"
printf '%s\n' "$remote" | ssh -p "$port" -- "$host" "bash -s -- '$path' '$id' '$service'"

echo
echo "Terkirim. Server lama menunggu permainan aktif selesai, paling lama 20 menit, lalu versi baru menyala."
echo "Pantau: ssh -p $port $host systemctl status $service"
echo "Kembali ke versi sebelumnya: arahkan $path/current ke rilis lama di $path/releases, lalu restart layanan."
