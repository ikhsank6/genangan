import { VEHICLES, type ItemKind } from "../../../shared/config.ts";
import { asCabang, CABANG, clamp, distanceToBox, FINISH_S, jalurCabang, lebarCabang, OBSTACLE_BOXES, OBSTACLES, roadEdge, RUTE, shallowLane, toWorld, type Cabang, type RoutePoint } from "../../../shared/map.ts";
import { safePath, type Rng } from "./holes.ts";

export interface ItemSim { id: string; kind: ItemKind; x: number; z: number; y: number; taken: boolean; /** Detik sampai muncul lagi. */ back: number }

const ROW = 5;
const STEP = 2.4;
/** Jarak antarderet nasi bungkus di dalam cabang. */
const DERET = 34;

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
  const near = (s: number, want: number, c?: Cabang): number => {
    const lo = (c ? asCabang(c, s) - lebarCabang(c, s) : -roadEdge(s, -1)) + 0.8;
    const hi = (c ? asCabang(c, s) + lebarCabang(c, s) : roadEdge(s, 1)) - 0.8;
    for (let k = 0; k < 40; k++) {
      const d = clamp(want + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.3, lo, hi);
      if (free(s, d, holes)) return d;
    }
    return clamp(want, lo, hi);
  };
  const { nasi, obat, kresek, angkut } = RUTE.titipan;
  for (const from of nasi) {
    // Di jalan yang rata dangkalnya deretnya boleh melebar ke mana saja.
    const rata = RUTE.dalam(from, 0, 1) - RUTE.dalam(from, 0, 0) < 0.05;
    const lean = (rng() - 0.5) * (rata ? 4 : 1);
    for (let i = 0; i < ROW; i++) {
      const s = from + i * STEP;
      add("nasi", s, near(s, shallowLane(s) + lean + Math.sin(i * 0.8) * 0.4));
    }
  }
  for (const { from, to, side } of obat) {
    const s = from + rng() * (to - from);
    add("obat", s, near(s, side * (roadEdge(s, side) - 1.6)));
  }
  // Tiap cabang punya titipannya sendiri, jadi memilih jalan lain tidak merugikan.
  for (const c of CABANG) {
    const dari = c.from + c.landai, sampai = c.to - c.landai;
    for (let from = dari; from + ROW * STEP < sampai; from += DERET) {
      for (let i = 0; i < ROW; i++) add("nasi", from + i * STEP, near(from + i * STEP, jalurCabang(c, from + i * STEP), c));
    }
    const s = dari + rng() * (sampai - dari);
    add("obat", s, near(s, asCabang(c, s) + (rng() < 0.5 ? -1 : 1) * (c.lebar - 1), c));
  }
  // Kucingnya menunggu di atap salah satu mobil yang macet, yang sisinya bisa dilewati mobil.
  const roofs = OBSTACLES.filter((o) => o.ruas === 0 && o.macet && o.kind === "mobil" && o.s < FINISH_S - 40);
  const start = Math.floor(rng() * roofs.length);
  const roof = [...roofs.slice(start), ...roofs.slice(0, start)].find((o) => [-1, 1].some((side) => {
    const beside = o.d + side * (o.halfW + VEHICLES.suv.halfW + 0.4);
    return Math.abs((safePath(holes, () => beside)?.[Math.round(o.s)] ?? Infinity) - beside) < 0.4;
  })) ?? roofs[start];
  add("kucing", roof.s, roof.d, roof.h + 0.2);
  for (const at of kresek) {
    const s = at + (rng() - 0.5) * 6;
    add("kresek", s, near(s, shallowLane(s)));
  }
  for (const [s, d] of angkut) add("angkut", s, near(s, d));
  return items;
}
