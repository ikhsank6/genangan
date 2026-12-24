import { colorHex } from "../../shared/config.ts";
import { FINISH_S, SAFE_POSTS, S_MAX, S_MIN, sectorAt, SECTORS, toWorld, TUNNEL } from "../../shared/map.ts";
import type { HudModel } from "../contracts.ts";
import type { Dialog, Dialogs } from "./dialog.ts";
import { h, s, text } from "./dom.ts";
import { CITIES, COAST, FICTION, MONAS, RING_ROAD, RIVERS, type Geo } from "./map-data.ts";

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
  const ring = `M${line(RING_ROAD)}Z`;
  return s("svg", { class: "peta-kota", viewBox: "-6 -46 606 622", role: "img", "aria-label": "Skema Jakarta: Teluk Jakarta di utara, lima kota administrasi, sungai dan kanal banjir, tol lingkar dalam, dan Monas." },
    s("path", { class: "peta-laut", d: `M-6 -46H600V24L${line([...COAST].reverse())}L-6 66Z` }),
    ...CITIES.map((c) => s("path", { class: "peta-wilayah", d: `M${line(c.path)}Z` })),
    ...RIVERS.map((r) => s("path", { class: "peta-sungai", d: curve(r.path) })),
    s("path", { class: "peta-tol", d: ring }), s("path", { class: "peta-tol-tengah", d: ring }),
    s("g", { class: "peta-monas", transform: `translate(${gx(MONAS[0])} ${gy(MONAS[1])})` },
      s("path", { d: "M-9 0H9L4 -5H2L1 -25 0 -30 -1 -25 -2 -5H-4Z" }), s("text", { x: -11, y: 0, "text-anchor": "end" }, "Monas")),
    label("peta-teluk", [828, 82], "Teluk Jakarta"),
    ...RIVERS.map((r) => label("peta-nama-sungai", r.at, r.name, r.turn)),
    ...CITIES.map((c) => label("peta-nama-kota", c.at, c.name)),
    s("g", { class: "peta-fiksi", transform: `translate(${gx(FICTION[0])} ${gy(FICTION[1])})` }, s("rect", { x: -9, y: -20, width: 18, height: 40 }), s("text", { x: -15, y: 5, "text-anchor": "end" }, "Rute kita")));
}

function shapeOf(kind: Mark["kind"]): SVGElement {
  if (kind === "kendaraan") return s("rect", { x: -13, y: -13, width: 26, height: 26 });
  if (kind === "titipan") return s("path", { d: "M0 -17L17 0 0 17 -17 0Z" });
  return s("circle", { r: kind === "saya" ? 17 : 12 });
}

/** Rute digambar dari toWorld(). Tegak di layar sempit, mendatar di layar lebar. */
class RouteMap {
  readonly el: SVGSVGElement;
  private readonly live = s("g", {});
  private readonly font: number;

  constructor(private readonly vertical: boolean) {
    this.font = vertical ? 29 : 25;
    const road = (a: number, b: number): string => {
      const pts: string[] = [];
      for (let q = a; q < b; q += 6) pts.push(this.at(q, 0).join(" "));
      pts.push(this.at(b, 0).join(" "));
      return `M${pts.join("L")}`;
    };
    const names = SECTORS.map((q) => {
      const mid = (q.from + q.to) / 2;
      const [x, y] = this.at(mid, 0);
      // Nama ditaruh di luar belokan terdekat supaya tidak menimpa jalan.
      const near = [-60, -30, 0, 30, 60].map((k) => this.at(mid + k, 0));
      const at = vertical ? { x: Math.min(...near.map((p) => p[0])) - 30, y, "text-anchor": "end" } : { x, y: Math.max(...near.map((p) => p[1])) + 46, "text-anchor": "middle" };
      return s("g", { class: "rute-sektor" }, s("text", at, q.short), s("text", { ...at, y: at.y + this.font + 3, class: "rute-jarak" }, `${q.to - q.from} m`));
    });
    const borders = SECTORS.slice(1).map((q) => s("path", { class: "rute-batas", d: `M${this.at(q.from, -30).join(" ")}L${this.at(q.from, 30).join(" ")}` }));
    const posts = SAFE_POSTS.map((p) => {
      const [x, y] = this.at(p.s, 0);
      return s("g", { class: "rute-pos", transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, s("rect", { x: -16, y: -16, width: 32, height: 32, rx: 4 }), s("text", { y: 9, "text-anchor": "middle" }, String(p.id + 1)));
    });
    const whole = road(S_MIN, S_MAX - 5);
    this.el = s("svg", { class: `peta-rute ${vertical ? "tegak" : "datar"}`, viewBox: vertical ? "-190 -1050 700 1110" : "-70 -400 1180 500", role: "img", "aria-label": "Rute dari Pos Siaga lewat Komplek, Underpass, dan Protokol sampai Flyover." },
      s("path", { class: "rute-tepi", d: whole }), s("path", { class: "rute-aspal", d: whole }), s("path", { class: "rute-bawah", d: road(TUNNEL.from, TUNNEL.to) }), ...borders, ...names, ...posts, this.live);
  }

  private at(q: number, d: number): [number, number] {
    const p = toWorld(q, d);
    // Kanan pengemudi adalah −x dunia, jadi x dibalik supaya belokan di peta tidak tercermin.
    return this.vertical ? [200 - p.x, -p.z] : [p.z, -p.x];
  }

  draw(marks: readonly Mark[]): void {
    const taken: { x: number; y: number; w: number }[] = [];
    const rank = { saya: 0, teman: 1, kendaraan: 2, titipan: 3 };
    const gap = this.font + 6;
    const drawn = [...marks].sort((a, b) => rank[a.kind] - rank[b.kind]).map((m) => {
      const [x, y] = this.at(m.s, m.d);
      const name = m.kind === "saya" ? "Kamu" : m.name;
      const w = name.length * this.font * 0.6 + 12;
      let lx = this.vertical ? x + 46 : Math.max(-64, Math.min(1100 - w, x - w / 2));
      let ly = this.vertical ? y : y - 44;
      // Nama digeser menjauh dari jalan sampai tidak menimpa nama lain.
      while (taken.some((t) => lx < t.x + t.w && lx + w > t.x && Math.abs(ly - t.y) < gap)) ly -= gap;
      taken.push({ x: lx, y: ly, w });
      const shape = shapeOf(m.kind);
      shape.setAttribute("fill", m.color.startsWith("#") ? m.color : colorHex(m.color));
      return s("g", { class: `tanda tanda-${m.kind}` },
        s("path", { class: "tanda-tali", d: this.vertical ? `M${x} ${y}L${lx - 4} ${ly}` : `M${x} ${y}L${lx + w / 2} ${ly + 8}` }),
        s("g", { transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})` }, shape),
        s("text", { x: lx, y: ly + (this.vertical ? 8 : 0) }, name));
    });
    this.live.replaceChildren(...drawn.reverse());
  }
}

export class JakartaMap {
  readonly dialog: Dialog;
  private route: RouteMap | null = null;
  private readonly slot = h("div", {});
  private readonly where = h("p", { class: "peta-posisi" });
  private readonly narrow = matchMedia("(max-width: 700px)");
  private marks: readonly Mark[] = [];
  private lastDraw = 0;

  constructor(dialogs: Dialogs) {
    const key = (kind: Mark["kind"], label: string): HTMLElement => h("li", {}, s("svg", { viewBox: "-20 -20 40 40", class: `tanda tanda-${kind}`, "aria-hidden": "true" }, shapeOf(kind)), label);
    this.dialog = dialogs.make({ title: "Peta Jakarta", className: "dialog-peta", onOpen: () => this.build() },
      h("div", { class: "peta" },
        h("section", { class: "peta-kanan" }, h("h3", {}, "Rute permainan"), this.where, this.slot,
          h("ul", { class: "peta-kunci" }, key("saya", "Kamu"), key("teman", "Teman"), key("kendaraan", "Kendaraan"), key("titipan", "Titipan")),
          h("h4", {}, "Tempat aman"), h("ol", { class: "peta-pos" }, ...SAFE_POSTS.map((p) => h("li", {}, p.name)))),
        h("section", { class: "peta-kiri" }, h("h3", {}, "Kota"), city(),
          h("p", { class: "catatan" }, "Skema, bukan untuk navigasi. Rute, nama tempat, dan letaknya di kota ini karangan."))));
    this.narrow.addEventListener("change", () => { if (this.dialog.isOpen) this.build(); });
  }

  update(marks: readonly Mark[], now: number): void {
    this.marks = marks;
    if (!this.dialog.isOpen || now - this.lastDraw < REFRESH_MS) return;
    this.lastDraw = now;
    this.draw();
  }

  private build(): void {
    this.route = new RouteMap(this.narrow.matches);
    this.slot.replaceChildren(this.route.el);
    this.draw();
  }

  private draw(): void {
    this.route?.draw(this.marks);
    const me = this.marks.find((m) => m.kind === "saya");
    const left = me ? Math.max(0, Math.round(FINISH_S - me.s)) : 0;
    text(this.where, !me ? "Armada belum berangkat. Perjalanannya sekitar 1 km." : me.s < 0 ? `Kamu di Pos Siaga. Flyover ${FINISH_S} m lagi.` : left === 0 ? "Kamu sudah di flyover." : `Kamu di ${sectorAt(me.s).name}. Flyover ${left} m lagi.`);
  }
}
