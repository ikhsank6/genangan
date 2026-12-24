import type { Builder } from "./builder.ts";
import { modelOf } from "./models.ts";

/** Mobil mogok atau mobil di antrean macet. Kerangka `b` dan `g` sudah diletakkan oleh pemanggil. */
export function parkedCar(b: Builder, g: Builder, style: number, kind: "mogok" | "macet"): { tail: [number, number, number] } {
  const m = modelOf<{ tail: [number, number, number] }>(`${kind}:${style}`);
  b.add(m.part("badan")!.geometry);
  g.add(m.part("lampu")!.geometry);
  return m.data;
}

/** Bus listrik kota, 10,7 m. Pintunya di kiri, menghadap trotoar. */
export function electricBus(b: Builder, g: Builder): void {
  const m = modelOf("bus");
  b.add(m.part("badan")!.geometry);
  g.add(m.part("lampu")!.geometry);
}
