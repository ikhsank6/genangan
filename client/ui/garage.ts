import { RIDE, STYLES, styleFor, VEHICLES, VEHICLE_TYPES, type VehicleSpec, type VehicleType } from "../../shared/config.ts";
import type { Choice } from "../contracts.ts";
import { cls, h, style, text } from "./dom.ts";
import { icon } from "./icons.ts";

const KEY = "armada.kendaraan";
const PIPS = 10;
/** Kata di pilihan jenis. Nama lengkapnya tampil besar di bawahnya. */
const KIND: Record<VehicleType, string> = { motor: "Motor", suv: "Mobil", gerobak: "Gerobak", perahu: "Perahu" };
const LINEUP: readonly Choice[] = VEHICLE_TYPES.flatMap((type) => STYLES[type].map((look) => ({ type, style: look.id })));

const kmh = (v: number): string => `${Math.round(v * 3.6)} km/jam`;
const cm = (v: number): string => `${Math.round(v * 100)} cm`;
interface Rate { label: string; of(s: VehicleSpec): number; say(v: number): string }
const RATES: readonly Rate[] = [
  { label: "Laju", of: (s) => s.fast, say: kmh },
  { label: "Di air dalam", of: (s) => s.deep, say: kmh },
  // Yang tidak bermesin tidak bisa mogok.
  { label: "Tahan air", of: (s) => s.limit ?? Infinity, say: (v) => (v === Infinity ? "bebas" : cm(v)) },
  { label: "Lompat", of: (s) => s.jump ** 2 / (2 * RIDE.gravity), say: cm }
];
/** Ruasnya dihitung terhadap nilai tertinggi di antara kendaraan. */
const TOP = RATES.map((r) => Math.max(...VEHICLE_TYPES.map((t) => r.of(VEHICLES[t])).filter(Number.isFinite)));

function saved(): Choice {
  try {
    const [type, look] = (localStorage.getItem(KEY) ?? "").split(":");
    const known = VEHICLE_TYPES.find((t) => t === type);
    if (known) return { type: known, style: styleFor(known, Number(look)) };
  } catch {
    // Tanpa penyimpanan, pilihannya mulai dari awal.
  }
  return LINEUP[0];
}

/** Pilihan kendaraan di kanan: panah di kedua sisi kendaraannya, lalu nama dan empat nilai di bawahnya. */
export class Garage {
  readonly el: HTMLElement;
  now: Choice = saved();
  private readonly kinds = new Map<VehicleType, HTMLInputElement>();
  private readonly name = h("h2", {});
  private readonly line = h("p", {});
  private readonly bars: { pips: HTMLElement; value: HTMLElement }[];
  private readonly prev: HTMLButtonElement;
  private readonly next: HTMLButtonElement;

  constructor(private readonly onPick: (c: Choice) => void) {
    const arrow = (label: string, by: number, side: string): HTMLButtonElement =>
      h("button", { type: "button", class: `panah-ganti ${side}`, "aria-label": label, onclick: () => this.step(by) }, icon("panah"));
    this.prev = arrow("Kendaraan sebelumnya", -1, "kiri");
    this.next = arrow("Kendaraan berikutnya", 1, "kanan");
    const kinds = h("fieldset", { class: "jenis" }, h("legend", { class: "hanya-pembaca" }, "Jenis kendaraan"), ...VEHICLE_TYPES.map((type) => {
      const input = h("input", { type: "radio", name: "jenis", value: type, onchange: () => this.choose({ type, style: 0 }) });
      this.kinds.set(type, input);
      return h("label", {}, input, h("span", {}, KIND[type]));
    }));
    this.bars = RATES.map(() => ({ pips: h("i", { class: "ruas" }), value: h("b", {}) }));
    this.el = h("section", { class: "garasi", "aria-label": "Kendaraan" }, this.prev, this.next,
      h("div", { class: "kain kain-garasi" }, kinds, h("div", { class: "garasi-nama", "aria-live": "polite" }, this.name, this.line),
        h("dl", {}, ...RATES.map((r, i) => h("div", {}, h("dt", {}, r.label), h("dd", {}, this.bars[i].pips, this.bars[i].value))))));
    this.draw();
  }

  /** Panah papan ketik di luar isian juga mengganti kendaraan. */
  key(e: KeyboardEvent): boolean {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return false;
    if (e.target instanceof Element && e.target.closest("input, textarea")) return false;
    this.step(e.key === "ArrowLeft" ? -1 : 1);
    return true;
  }

  /** Panahnya diletakkan di tengah tinggi kendaraan, di luar kain. */
  place(area: { x: number; y: number; w: number; h: number }): void {
    const box = this.el.getBoundingClientRect();
    const y = `${(area.y + area.h * 0.56 - box.top).toFixed(0)}px`;
    for (const b of [this.prev, this.next]) style(b, "top", y);
    style(this.prev, "left", `${(area.x + 8 - box.left).toFixed(0)}px`);
    style(this.next, "left", `${(area.x + area.w - 8 - box.left).toFixed(0)}px`);
  }

  private step(by: number): void {
    const i = LINEUP.findIndex((c) => c.type === this.now.type && c.style === this.now.style);
    this.choose(LINEUP[(i + by + LINEUP.length) % LINEUP.length]);
  }

  private choose(c: Choice): void {
    this.now = c;
    this.draw();
    try {
      localStorage.setItem(KEY, `${c.type}:${c.style}`);
    } catch {
      // Mode privat bisa menolak penyimpanan.
    }
    this.onPick(c);
  }

  private draw(): void {
    const { type, style: look } = this.now;
    const spec = VEHICLES[type];
    this.kinds.get(type)!.checked = true;
    text(this.name, STYLES[type].find((x) => x.id === look)?.label ?? spec.label);
    text(this.line, spec.kalimat);
    RATES.forEach((r, i) => {
      const v = r.of(spec);
      style(this.bars[i].pips, "--isi", String(Math.min(PIPS, Math.max(1, Math.round((v / TOP[i]) * PIPS)))));
      text(this.bars[i].value, r.say(v));
      cls(this.bars[i].pips, "bebas", v === Infinity);
    });
  }
}
