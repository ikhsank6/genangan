import { DAAN_MOGOT } from "./daan-mogot.ts";
import type { DefRute, MisiId } from "./jenis.ts";
import { KEMANG } from "./kemang.ts";
import { MAMPANG } from "./mampang.ts";

/** Semua misi, urut seperti di layar depan. Masing-masing satu tujuan. */
export const MISI: readonly DefRute[] = [MAMPANG, KEMANG, DAAN_MOGOT];
export const MISI_IDS = MISI.map((m) => m.id) as [MisiId, ...MisiId[]];
export const misi = (id: string): DefRute => MISI.find((m) => m.id === id) ?? MISI[0];
