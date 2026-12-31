import type { Settings, SettingsStore } from "./contracts.ts";
import { clamp } from "../shared/map.ts";

const KEY = "armada.pengaturan";

const defaults = (): Settings => ({
  volume: 0.8,
  voiceVolume: 1,
  voiceMode: "tekan",
  reducedShake: matchMedia("(prefers-reduced-motion: reduce)").matches
});

const num = (v: unknown, lo: number, hi: number, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : fallback);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);

/** Isi localStorage bisa diubah siapa saja, jadi tiap nilai diperiksa. */
function clean(raw: Partial<Settings>, base: Settings): Settings {
  return {
    volume: num(raw.volume, 0, 1, base.volume),
    voiceVolume: num(raw.voiceVolume, 0, 1, base.voiceVolume),
    voiceMode: raw.voiceMode === "terbuka" || raw.voiceMode === "tekan" ? raw.voiceMode : base.voiceMode,
    reducedShake: bool(raw.reducedShake, base.reducedShake)
  };
}

function load(): Partial<Settings> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

export function createSettings(): SettingsStore {
  let now = clean(load(), defaults());
  const listeners = new Set<(s: Readonly<Settings>) => void>();
  return {
    get: () => now,
    set(patch) {
      now = clean({ ...now, ...patch }, now);
      try {
        localStorage.setItem(KEY, JSON.stringify(now));
      } catch {
        // Mode privat bisa menolak penyimpanan. Pengaturan tetap berlaku sampai halaman ditutup.
      }
      for (const cb of listeners) cb(now);
    },
    subscribe(cb) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    }
  };
}
