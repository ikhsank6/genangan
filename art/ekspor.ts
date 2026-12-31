/**
 * Membangun art/models/: deskripsi bentuk di folder ini → Blender (haluskan.py dan orang.py) → berkas untuk klien.
 * Jalankan dengan `npm run model`. Butuh Blender 5; alamatnya bisa diisi lewat BLENDER.
 */
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CAR_STYLES, MOTOR_STYLES } from "../shared/config.ts";
import { bajajModel, RUPA_BAJAJ } from "./bajaj.ts";
import { busModel, carModel, stalledModel } from "./mobil.ts";
import { DAGANG, dagangModel } from "./dagang.ts";
import { boatModel, cartModel, motorModel } from "./motor.ts";
import { orangModels } from "./orang.ts";
import { RUPA_SEPEDA, sepedaModel } from "./sepeda.ts";
import type { Model } from "./sketsa.ts";
import { RUPA_TRUK, trukModel } from "./truk.ts";
import { angkutModel, becakModel } from "./warga.ts";

const models: Record<string, Model> = { "gerobak:0": cartModel(), "perahu:0": boatModel(), bus: busModel(), angkut: angkutModel(), becak: becakModel() };
for (const m of MOTOR_STYLES) models[`motor:${m.id}`] = motorModel(m.id);
for (const c of CAR_STYLES) {
  models[`suv:${c.id}`] = carModel(c.id);
  // Hanya untuk dunia 3D lama di art/world. Fotonya memakai model `suv` yang lebih halus.
  models[`macet:${c.id}`] = { ...stalledModel(c.id), rinci: 0, batas: { badan: 3000 } };
}
for (let v = 0; v < RUPA_TRUK; v++) models[`truk:${v}`] = trukModel(v);
for (let v = 0; v < RUPA_SEPEDA; v++) models[`sepeda:${v}`] = sepedaModel(v);
for (let v = 0; v < RUPA_BAJAJ; v++) models[`bajaj:${v}`] = bajajModel(v);
for (const v of DAGANG) models[`dagang:${v}`] = dagangModel(v);

/** `npm run model` membangun semuanya. Kata sesudahnya membatasi: `orang`, atau awalan nama kendaraan. */
const only = process.argv[2];
const here = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "armada-model-"));
function blender(script: string, data: unknown, target: string): void {
  const input = join(dir, `${script}.json`);
  writeFileSync(input, JSON.stringify(data));
  const run = spawnSync(process.env.BLENDER ?? "blender", ["--background", "--factory-startup", "--python-exit-code", "1", "--python", here(script), "--", input, process.env.HASIL ?? here(`./models/${target}`)], { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" });
  if (run.error) throw new Error(`Blender tidak bisa dijalankan: ${run.error.message}`);
  console.log(run.stdout.split("\n").filter((l) => !/^(Blender|Read prefs|$)/.test(l)).join("\n"));
  if (run.status !== 0) process.exitCode = 1;
}
try {
  if (!only || only === "orang") blender("orang.py", orangModels(), "orang.bin");
  if (only !== "orang") blender("haluskan.py", Object.fromEntries(
    Object.entries(models).filter(([name]) => !only || name.startsWith(only)).map(([name, m]) => [name, { ...m, bagian: Object.fromEntries(Object.entries(m.bagian).filter(([, k]) => k.isi.length).map(([part, k]) => [part, k.isi])) }])
  ), "kendaraan.bin");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
