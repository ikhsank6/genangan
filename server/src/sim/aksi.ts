import { COMBO_MAX, MEPET, OMBAK, TRICKS, type TrickKind, type VehicleType } from "../../../shared/config.ts";
import { OBSTACLE_BOXES } from "../../../shared/map.ts";
import { gapTo, type RideBody } from "../../../shared/ride.ts";
import type { RideEvent } from "../../../shared/state.ts";

export interface Award { kind: TrickKind; points: number; combo: number }

/** Benturan dan ketelodoran yang menghapus kombo. */
const BREAKS: ReadonlySet<RideEvent> = new Set<RideEvent>(["tabrak", "lubang", "mogok", "ombak"]);
/** Celah di bawah ini berarti bersentuhan. */
const TOUCH = 0.03;
/** Sejauh ini dari rintangan berarti sudah lewat. */
const PASSED = 1.6;
const NEAR = 9;

/** Poin dan kombo satu pemain. Tiap rintangan dan tiap potong jalan yang disapu ombak hanya dihitung sekali, jadi bolak-balik di tempat yang sama tidak menambah apa pun. */
export class Aksi {
  points = 0;
  combo = 1;
  best = 1;
  count = 0;
  private readonly done = new Set<string>();
  /** Rintangan yang sedang dilewati dan celah tersempitnya. */
  private readonly passing = new Map<number, number>();

  /** Titipan dikali kombo, tetapi tidak menaikkannya. */
  pick(value: number): number {
    const got = value * this.combo;
    this.points += got;
    return got;
  }
  trick(kind: TrickKind): Award {
    const combo = this.combo;
    const points = TRICKS[kind].points * combo;
    this.points += points;
    this.count++;
    this.combo = Math.min(COMBO_MAX, combo + 1);
    this.best = Math.max(this.best, this.combo);
    return { kind, points, combo };
  }

  private once(key: string, kind: TrickKind): Award | null {
    if (this.done.has(key)) return null;
    this.done.add(key);
    return this.trick(kind);
  }

  /** Kejadian kendaraan pada langkah ini, di `s` meter dari awal rute. */
  heard(e: RideEvent, s: number): Award | null {
    if (e === "lolos") return this.once(`ombak${Math.floor(s / OMBAK.patch)}`, "ombak");
    if (BREAKS.has(e)) {
      this.combo = 1;
      if (e === "tabrak") for (const i of this.passing.keys()) this.passing.set(i, 0);
    }
    return null;
  }

  /** Sesudah kendaraan bergerak: celah sempit yang baru dilewati. */
  watch(b: RideBody, type: VehicleType): Award[] {
    if (b.mode !== "jalan") return [];
    const out: Award[] = [];
    OBSTACLE_BOXES.forEach((box, i) => {
      if (Math.abs(box.x - b.x) > NEAR || Math.abs(box.z - b.z) > NEAR) return void this.passing.delete(i);
      const gap = gapTo(b, type, box);
      const least = this.passing.get(i);
      if (gap < MEPET.gap && (least !== undefined || b.speed > MEPET.speed)) this.passing.set(i, Math.min(least ?? gap, gap));
      else if (least !== undefined && gap > PASSED) {
        this.passing.delete(i);
        const got = least > TOUCH ? this.once(`mepet${i}`, "mepet") : null;
        if (got) out.push(got);
      }
    });
    return out;
  }
}
