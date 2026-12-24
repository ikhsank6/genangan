import { ITEMS, WARGA_NAMES, type ItemKind } from "../../../shared/config.ts";
import { distanceToBox, inCanalStretch, OBSTACLE_BOXES, roadEdge, SAFE_POSTS, toWorld, type RoutePoint } from "../../../shared/map.ts";
import type { ItemView } from "../../../shared/state.ts";
import type { Rng } from "./holes.ts";

export interface ItemSim extends ItemView {
  /** Kursi yang dipakai di kendaraan, −1 kalau tidak memakai kursi. */
  seat: number;
  /** Pemain yang pernah menggendongnya. */
  carriers: Set<string>;
}

type Spot = (rng: Rng) => RoutePoint;
const between = (rng: Rng, a: number, b: number): number => a + rng() * (b - a);
/** Di pinggir jalan. Sisi saluran dihindari karena arusnya menyeret orang ke sana. */
const kerb = (from: number, to: number): Spot => (rng) => {
  const s = between(rng, from, to);
  const side = inCanalStretch(s) || rng() < 0.5 ? -1 : 1;
  return { s, d: side * (roadEdge(s, side) - 0.6) };
};
const road = (from: number, to: number): Spot => (rng) => {
  const s = between(rng, from, to);
  return { s, d: (rng() * 2 - 1) * (Math.min(roadEdge(s, -1), roadEdge(s, 1)) - 1) };
};
const post = (...ids: number[]): Spot => (rng) => {
  const p = SAFE_POSTS[ids[Math.floor(rng() * ids.length)]];
  return { s: p.s + (rng() - 0.5) * 8, d: p.d + (rng() - 0.5) };
};

const PLACES: Record<ItemKind, readonly Spot[]> = {
  warga: [post(1, 2), post(4, 5)],
  dispenser: [kerb(200, 320)],
  paket: [road(50, 160), road(380, 500), road(600, 760)],
  kucing: [kerb(780, 980)]
};
const HOLE_GAP = 1.2;
const OBSTACLE_GAP = 0.6;

/** Menyebar titipan di sepanjang rute, tidak di atas lubang atau rintangan. */
export function scatterItems(rng: Rng, holes: readonly RoutePoint[]): ItemSim[] {
  const names = [...WARGA_NAMES];
  const items: ItemSim[] = [];
  for (const kind of Object.keys(PLACES) as ItemKind[]) {
    for (const spot of PLACES[kind]) {
      let at = toWorld(0, 0);
      for (let tries = 0; tries < 200; tries++) {
        const r = spot(rng);
        at = toWorld(r.s, r.d);
        const clear =
          holes.every((h) => Math.hypot(h.s - r.s, h.d - r.d) > HOLE_GAP) &&
          OBSTACLE_BOXES.every((b) => distanceToBox(b, at.x, at.z) > OBSTACLE_GAP);
        if (clear) break;
      }
      const name = kind === "warga" ? names.splice(Math.floor(rng() * names.length), 1)[0] : ITEMS[kind].label;
      items.push({ id: `i${items.length}`, kind, name, ...at, holderId: "", delivered: false, seat: -1, carriers: new Set() });
    }
  }
  return items;
}
