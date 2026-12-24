import type { HudTag } from "../contracts.ts";
import { cls, h, show, style, text } from "./dom.ts";
import { icon, MARK_WORD } from "./icons.ts";

/** Tinggi label tanpa dan dengan ucapan, dan setengah tinggi ditambah jarak napas. */
const TAG_H = 32;
const TAG_SAY_H = 66;
const TAG_HALF = 22;

/** Area layar yang tidak tertutup HUD. `left` dan `right` = batas atas dan bawah di tiap sisi. */
export interface FreeArea { from: number; to: number; left: readonly [number, number]; right: readonly [number, number] }

interface TagRow { el: HTMLElement; say: HTMLElement; name: HTMLElement; extra: HTMLElement; arrow: SVGSVGElement; mark: HTMLElement; markName: string }
interface Placed { t: HudTag; row: TagRow; x: number; /** Tepi atas label. */ y: number; tall: number }

/** Nama pemain: di atas kepalanya, atau di tepi layar dengan panah kalau orangnya tidak terlihat. */
export class Tags {
  readonly el = h("div", { class: "label-lapis", "aria-hidden": "true" });
  area: FreeArea = { from: 0, to: Infinity, left: [0, Infinity], right: [0, Infinity] };
  private readonly rows = new Map<string, TagRow>();

  draw(tags: readonly HudTag[]): void {
    const { from, to } = this.area;
    const heads: Placed[] = [];
    const sides: { left: Placed[]; right: Placed[] } = { left: [], right: [] };
    for (const t of tags) {
      const tall = t.say !== "" && t.edge === null ? TAG_SAY_H : TAG_H;
      const p: Placed = { t, row: this.row(t), x: t.x, y: t.edge === null ? t.y - tall : t.y - tall / 2, tall };
      if (t.edge === null) {
        heads.push(p);
        continue;
      }
      const side = Math.cos(t.edge) < 0 ? "left" : "right";
      const [top, bottom] = this.area[side];
      p.x = Math.min(Math.max(t.x, from), to);
      p.y = Math.min(Math.max(t.y, top + TAG_HALF), Math.max(top, bottom) - TAG_HALF) - tall / 2;
      sides[side].push(p);
    }
    for (const side of ["left", "right"] as const) spread(sides[side], ...this.area[side]);
    // Nama di atas kepala tidak bergeser. Yang di tepi turun sampai tidak menutupinya.
    const placed = [...heads];
    for (const p of [...sides.left, ...sides.right]) {
      for (let hit = placed.find((q) => overlap(p, q)); hit; hit = placed.find((q) => overlap(p, q))) p.y = hit.y + hit.tall + 4;
      placed.push(p);
    }
    for (const p of placed) place(p);
    for (const [id, row] of this.rows) {
      if (tags.some((t) => t.id === id)) continue;
      row.el.remove();
      this.rows.delete(id);
    }
  }

  clear(): void {
    this.el.replaceChildren();
    this.rows.clear();
  }

  private row(t: HudTag): TagRow {
    let row = this.rows.get(t.id);
    if (!row) {
      const say = h("p", { class: "label-kata bilah", hidden: true });
      const name = h("b", {});
      const extra = h("span", {});
      const arrow = icon("panah", "ikon panah");
      const mark = h("span", { class: "label-ikon" });
      row = { el: h("div", { class: "label" }, say, h("p", { class: "label-baris bilah" }, arrow, mark, name, extra)), say, name, extra, arrow, mark, markName: "" };
      this.rows.set(t.id, row);
      this.el.append(row.el);
    }
    return row;
  }
}

function place({ t, row, x, y }: Placed): void {
  const edge = t.edge;
  style(row.el, "transform", `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translateX(${(-100 * before(edge)).toFixed(0)}%)`);
  style(row.el, "--warna", t.color);
  text(row.name, t.name);
  if (row.markName !== t.mark) {
    row.markName = t.mark;
    row.mark.replaceChildren(...(t.mark ? [icon(t.mark)] : []));
  }
  const word = t.mark && t.mark !== "bicara" ? MARK_WORD[t.mark] : "";
  text(row.extra, [word, edge === null ? "" : `${Math.round(t.distance)} m`].filter(Boolean).join(", "));
  cls(row.el, "genting", t.mark === "mogok");
  show(row.arrow, edge !== null);
  cls(row.arrow.parentElement!, "balik", edge !== null && Math.cos(edge) > 0.3);
  if (edge !== null) style(row.arrow, "transform", `rotate(${edge.toFixed(2)}rad)`);
  show(row.say, t.say !== "" && edge === null);
  text(row.say, t.say);
}

/** Perkiraan lebar label. Mengukur DOM pada tiap gambar terlalu mahal. */
const width = (t: HudTag): number => 48 + 8.5 * (t.name.length + (t.mark && t.mark !== "bicara" ? MARK_WORD[t.mark].length + 1 : 0)) + (t.edge === null ? 0 : 70);
/** Bagian lebar label yang berada di kiri titiknya: setengah di atas kepala, seluruhnya di tepi kanan. */
const before = (edge: number | null): number => (edge === null ? 0.5 : 0.5 + 0.5 * Math.cos(edge));

function overlap(p: Placed, q: Placed): boolean {
  const [a, b] = [width(p.t), width(q.t)];
  const [x, z] = [p.x - a * before(p.t.edge), q.x - b * before(q.t.edge)];
  return x < z + b && z < x + a && p.y < q.y + q.tall && q.y < p.y + p.tall;
}

/** Menyusun label dari atas ke bawah tanpa bertumpuk, lalu mendorongnya naik kalau melewati batas bawah. */
function spread(list: Placed[], top: number, bottom: number): void {
  list.sort((a, b) => a.y - b.y);
  let next = top;
  for (const p of list) {
    p.y = Math.max(p.y, next);
    next = p.y + p.tall + 4;
  }
  let limit = bottom;
  for (const p of [...list].reverse()) {
    p.y = Math.min(p.y, limit - p.tall);
    limit = p.y - 4;
  }
}
