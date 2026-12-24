import type { Quality, Settings, SettingsStore } from "./contracts.ts";
import { clamp } from "../shared/map.ts";

const KEY = "armada.pengaturan";
const QUALITIES: readonly Quality[] = ["rendah", "sedang", "tinggi"];

/** Tebakan awal. Pemain tetap bisa menggantinya di menu. */
function guessQuality(): Quality {
  const cores = navigator.hardwareConcurrency ?? 4;
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  const phone = matchMedia("(pointer: coarse)").matches;
  if (cores <= 4 || memory <= 4) return "rendah";
  return phone && (cores < 8 || memory < 6) ? "rendah" : "sedang";
}

const defaults = (): Settings => ({
  quality: guessQuality(),
  volume: 0.8,
  voiceVolume: 1,
  look: 1,
  voiceMode: "tekan",
  toggleHold: false,
  reducedShake: matchMedia("(prefers-reduced-motion: reduce)").matches
});

const num = (v: unknown, lo: number, hi: number, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? clamp(v, lo, hi) : fallback);
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === "boolean" ? v : fallback);

/** Isi localStorage bisa diubah siapa saja, jadi tiap nilai diperiksa. */
function clean(raw: Partial<Settings>, base: Settings): Settings {
  return {
    quality: QUALITIES.includes(raw.quality as Quality) ? (raw.quality as Quality) : base.quality,
    volume: num(raw.volume, 0, 1, base.volume),
    voiceVolume: num(raw.voiceVolume, 0, 1, base.voiceVolume),
    look: num(raw.look, 0.3, 2, base.look),
    voiceMode: raw.voiceMode === "terbuka" || raw.voiceMode === "tekan" ? raw.voiceMode : base.voiceMode,
    toggleHold: bool(raw.toggleHold, base.toggleHold),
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
