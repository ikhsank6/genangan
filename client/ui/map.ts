import { colorHex } from "../../shared/config.ts";
import { CABANG, FINISH_S, RUTE, sectorAt, SECTORS } from "../../shared/map.ts";
import type { HudModel } from "../contracts.ts";
import { kejadianDi } from "./cerita.ts";
import type { Dialog, Dialogs } from "./dialog.ts";
import { h, s, style, text } from "./dom.ts";
import { CITIES, COAST, MONAS, OUR_ROUTE, RING_ROAD, RIVERS, type Geo } from "./map-data.ts";

type Mark = HudModel["marks"][number];
const REFRESH_MS = 250;

const gx = (lon: number): number => (lon - 680) * 2;
const gy = (lat: number): number => (lat - 80) * 2;
const line = (g: Geo): string => g.map(([a, b]) => `${gx(a)} ${gy(b)}`).join("L");
/** Lengkung lewat titik tengah tiap ruas, supaya sungai tidak terlihat patah. */
function curve(g: Geo): string {
  let d = `M${gx(g[0][0])} ${gy(g[0][1])}`;
  for (let i = 1; i < g.length - 1; i++) d += `Q${gx(g[i][0])} ${gy(g[i][1])} ${(gx(g[i][0]) + gx(g[i + 1][0])) / 2} ${(gy(g[i][1]) + gy(g[i + 1][1])) / 2}`;
  const [a, b] = g[g.length - 1];
  return `${d}L${gx(a)} ${gy(b)}`;
}

function city(): SVGSVGElement {
  const label = (className: string, [x, y]: readonly [number, number], t: string, turn = 0): SVGTextElement =>
    s("text", { class: className, "text-anchor": "middle", transform: `translate(${gx(x)} ${gy(y)}) rotate(${turn})` }, t);
  const rute = OUR_ROUTE[RUTE.id];
  const ring = `M${line(RING_ROAD)}Z`;
  return s("svg", { class: "peta-kota", viewBox: "-6 -46 606 622", role: "img", "aria-label": `Skema Jakarta. Rute misi ini dari ${SECTORS[0].short} ke ${RUTE.tujuan}.` },
    s("path", { class: "peta-laut", d: `M-6 -46H600V24L${line([...COAST].reverse())}L-6 66Z` }),
    ...CITIES.map((c) => s("path", { class: "peta-wilayah", d: `M${line(c.path)}Z` })),
    ...RIVERS.map((r) => s("path", { class: "peta-sungai", d: curve(r.path) })),
    s("path", { class: "peta-tol", d: ring }), s("path", { class: "peta-tol-tengah", d: ring }),
    s("g", { class: "peta-monas", transform: `translate(${gx(MONAS[0])} ${gy(MONAS[1])})` },
      s("path", { d: "M-9 0H9L4 -5H2L1 -25 0 -30 -1 -25 -2 -5H-4Z" }), s("text", { x: -11, y: 0, "text-anchor": "end" }, "Monas")),
    label("peta-teluk", [828, 82], "Teluk Jakarta"),
    ...RIVERS.map((r) => label("peta-nama-sungai", r.at, r.name, r.turn)),
    ...CITIES.map((c) => label("peta-nama-kota", c.at, c.name)),
    ...["peta-kita-tepi", "peta-kita"].map((name) => s("path", { class: name, d: `M${line(rute.path)}` })), s("text", { class: "peta-nama-kota", x: gx(rute.label[0]), y: gy(rute.label[1]), "text-anchor": "end" }, "Rute kita"));
}

/** Rute dari bawah ke atas seperti di jalan: tiap ruas dengan papan duga setinggi banjir yang pernah terjadi di sana. */
export class JakartaMap {
  readonly dialog: Dialog;
  private readonly rows = new Map<number, HTMLElement>();
  private marks: readonly Mark[] = [];
  private lastDraw = 0;

  constructor(dialogs: Dialogs) {
    this.dialog = dialogs.make({ title: "Peta banjir", className: "dialog-peta", onOpen: () => this.build() });
  }

  /** Isinya mengikuti misi yang sedang dipilih. */
  private build(): void {
    this.rows.clear();
    const row = (id: number, name: string, cm: number, ...rest: HTMLElement[]): HTMLElement => {
      const here = h("p", { class: "ruas-siapa" });
      this.rows.set(id, here);
      const gauge = h("span", { class: "peil", "aria-hidden": "true" }, h("i", {}));
      style(gauge, "--cm", String(cm));
      return h("li", { class: cm ? "" : "kering" }, gauge, h("div", {}, h("h3", {}, name), ...rest, here));
    };
    const finish = SECTORS.length + 1;
    this.dialog.body.replaceChildren(
      h("div", { class: "peta" },
        h("ol", { class: "ruas-rute", reversed: true }, row(finish, RUTE.tujuan, 0, h("p", {}, "Kering. Kamu ditunggu di sini jam 19.00.")),
          ...[...SECTORS].reverse().map((q) => {
            const k = kejadianDi(q.id);
            const lain = CABANG.filter((c) => sectorAt(c.from) === q).map((c) => c.nama);
            return row(q.id, q.name, k.cm, h("p", { class: "ruas-tinggi" }, h("b", {}, k.tinggi), h("span", {}, k.kapan)), h("p", {}, k.catatan), ...(lain.length ? [h("p", { class: "ruas-lain" }, h("b", {}, "Jalan lain: "), lain.join(", "))] : []));
          })),
        h("div", {}, city(), h("p", { class: "catatan" }, "Tinggi air ini catatan kejadian lama dari pemberitaan, bukan info banjir hari ini. Jaraknya dipadatkan jadi 1 km, dan nama jalan kecilnya karangan."))));
    this.draw();
  }

  update(marks: readonly Mark[], now: number): void {
    this.marks = marks;
    if (!this.dialog.isOpen || now - this.lastDraw < REFRESH_MS) return;
    this.lastDraw = now;
    this.draw();
  }

  private draw(): void {
    for (const [id, el] of this.rows) {
      const here = this.marks.filter((m) => (m.s >= FINISH_S ? SECTORS.length + 1 : sectorAt(m.s).id) === id).sort((a, b) => Number(b.kind === "saya") - Number(a.kind === "saya"));
      const names = here.map((m) => (m.kind === "saya" ? "Kamu" : m.name));
      const key = here.map((m) => `${m.name}${m.color}`).join();
      if (el.dataset.isi === key) continue;
      el.dataset.isi = key;
      el.replaceChildren(...here.map((m, i) => {
        const dot = h("span", {});
        text(dot, `${names[i]} di sini`);
        style(dot, "--warna", m.color.startsWith("#") ? m.color : colorHex(m.color));
        return dot;
      }));
    }
  }
}
