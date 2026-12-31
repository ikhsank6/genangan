// Memotret ulang semua gambar kendaraan dan orang. Buka http://localhost:5173/dev/foto.html, periksa, lalu tekan Simpan.
import { potret } from "../art/foto.ts";
import { loadModels } from "../art/world/models.ts";

const kabar = document.querySelector<HTMLElement>("#kabar")!;
const simpan = document.querySelector<HTMLButtonElement>("#simpan")!;
await loadModels();
const hasil = await potret((t) => { kabar.textContent = t; });
document.querySelector("#lembar")!.append(hasil.lembar, hasil.wajah);
document.querySelector("#tokoh")!.append(...hasil.tokoh.values());
const besar = async (n: string): Promise<number> => new Blob([hasil.berkas.get(n)!]).size;
const ukuran = await Promise.all([...hasil.berkas.keys()].map(besar));
kabar.textContent = `${hasil.berkas.size} berkas, ${Math.round(ukuran.reduce((a, b) => a + b, 0) / 1024)} KB. Lembar ${hasil.lembar.width} x ${hasil.lembar.height}, ${Math.round((await besar("lembar.webp")) / 1024)} KB.`;
simpan.disabled = false;
simpan.addEventListener("click", async () => {
  simpan.disabled = true;
  for (const [nama, isi] of hasil.berkas) {
    const r = await fetch(`/__gambar/${nama}`, { method: "PUT", body: isi });
    if (!r.ok) { kabar.textContent = `Gagal menyimpan ${nama}: ${r.status}`; return; }
  }
  kabar.textContent = "Tersimpan di client/gambar";
  simpan.disabled = false;
});
Object.assign(window, { siap: true });
