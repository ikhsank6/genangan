import { ITEMS, type ItemKind } from "../../../shared/config.ts";
import { clamp, distanceToBox, OBSTACLE_BOXES, OBSTACLES, RAMPS, roadEdge, shallowLane, toWorld, type RoutePoint } from "../../../shared/map.ts";
import type { Rng } from "./holes.ts";

export interface ItemSim { id: string; kind: ItemKind; x: number; z: number; y: number; taken: boolean; /** Detik sampai muncul lagi. */ back: number }

const ROW = 5;
const STEP = 2.4;
/** Awal tiap deret nasi bungkus. Deretnya mengikuti jalur dangkal, jadi sekaligus menunjukkan jalan. */
const ROWS = [30, 72, 112, 176, 222, 262, 296, 362, 396, 442, 478, 512, 566, 592, 640, 668, 706, 748, 784, 850, 886, 924, 982];
const RISKY: readonly { from: number; to: number; side: -1 | 1 }[] = [{ from: 190, to: 330, side: 1 }, { from: 400, to: 500, side: -1 }, { from: 650, to: 730, side: 1 }, { from: 860, to: 940, side: 1 }];
const KRESEK = [338, 416, 556, 772];

const free = (s: number, d: number, holes: readonly RoutePoint[], gap = 1.1): boolean => {
  const p = toWorld(s, d);
  return holes.every((h) => Math.hypot(h.s - s, h.d - d) > gap) && OBSTACLE_BOXES.every((b) => distanceToBox(b, p.x, p.z) > 0.5);
};

/** Menyebar titipan dan kresek. Jumlahnya sama di semua permainan, letaknya tidak. */
export function scatterItems(rng: Rng, holes: readonly RoutePoint[]): ItemSim[] {
  const items: ItemSim[] = [];
  const add = (kind: ItemKind, s: number, d: number, y = 0.5): void => {
    items.push({ id: `i${items.length}`, kind, ...toWorld(s, d), y, taken: false, back: 0 });
  };
  const near = (s: number, want: number): number => {
    const lo = -roadEdge(s, -1) + 0.8;
    const hi = roadEdge(s, 1) - 0.8;
    for (let k = 0; k < 40; k++) {
      const d = clamp(want + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.3, lo, hi);
      if (free(s, d, holes)) return d;
    }
    return clamp(want, lo, hi);
  };
  for (const from of ROWS) {
    const lean = (rng() - 0.5) * (from < 340 ? 4 : 1);
    for (let i = 0; i < ROW; i++) {
      const s = from + i * STEP;
      add("nasi", s, near(s, shallowLane(s) + lean + Math.sin(i * 0.8) * 0.4));
    }
  }
  // Lengkung nasi di udara sesudah tiap papan.
  for (const r of RAMPS) for (let i = 0; i < 3; i++) add("nasi", r.s + r.len + 1 + i * 1.8, r.d, r.h + 1.1 - (i - 0.6) ** 2 * 0.22);
  for (const { from, to, side } of RISKY) {
    const s = from + rng() * (to - from);
    add("obat", s, near(s, side * (roadEdge(s, side) - 1.6)));
  }
  // Kucingnya menunggu di atap salah satu mobil yang macet.
  const roofs = OBSTACLES.filter((o) => o.macet && RAMPS.some((r) => Math.abs(r.d - o.d) < 0.5 && o.s > r.s && o.s - r.s < 30));
  const roof = roofs[Math.floor(rng() * roofs.length)];
  add("kucing", roof.s, roof.d, roof.h + 0.2);
  for (const at of KRESEK) {
    const s = at + (rng() - 0.5) * 6;
    add("kresek", s, near(s, shallowLane(s)));
  }
  return items;
}
export const totalOf = (items: Iterable<ItemSim>): number => [...items].reduce((n, i) => n + ITEMS[i.kind].value, 0);
