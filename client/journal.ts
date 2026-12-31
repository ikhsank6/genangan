import { CABANG, ruasAt, SAFE_POSTS, sectorAt } from "../shared/map.ts";
import type { Moment, MomentKind } from "./contracts.ts";

const LIMIT = 5;
/** Seberapa layak diceritakan. Kejadian sejenis yang berulang makin kecil nilainya, supaya ceritanya tidak lima kali mogok. */
const WEIGHT: Record<MomentKind, number> = { sampai: 9, kucing: 7, bantu: 6, mogok: 4, lubang: 3 };
const HALTE_RANGE = 45;

/** Nama tempat untuk satu kalimat cerita, lengkap dengan kata depannya. */
export function placeAt(s: number, d: number): string {
  const cabang = CABANG[ruasAt(s, d) - 1];
  if (cabang) return `di ${cabang.nama}`;
  const halte = SAFE_POSTS.find((p) => p.name.startsWith("Halte") && Math.abs(p.s - s) < HALTE_RANGE);
  return halte ? `dekat ${halte.name}` : `di ${sectorAt(s).name}`;
}

/** Kejadian yang dialami regu sejak pemain ini masuk. Hanya dari pesan yang memang diterimanya. */
export class Journal {
  private list: Moment[] = [];

  add(m: Moment): void {
    this.list.push(m);
  }
  clear(): void {
    this.list = [];
  }

  /** Yang paling penting, berurutan waktu. */
  best(): Moment[] {
    const left = [...this.list];
    const out: Moment[] = [];
    while (left.length && out.length < LIMIT) {
      const worth = (m: Moment): number =>
        WEIGHT[m.kind] / (1 + out.filter((o) => o.kind === m.kind).length + (out.some((o) => o.kind === m.kind && o.playerId === m.playerId) ? 0.5 : 0));
      let top = 0;
      for (let i = 1; i < left.length; i++) if (worth(left[i]) > worth(left[top])) top = i;
      out.push(...left.splice(top, 1));
    }
    return out.sort((a, b) => a.atMs - b.atMs);
  }
}
