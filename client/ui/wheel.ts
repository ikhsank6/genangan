import { PHRASES } from "../../shared/config.ts";
import { cls, h, s, show, text } from "./dom.ts";

const DEAD = 26;
const REACH = 90;
const STEP = (Math.PI * 2) / PHRASES.length;
const at = (angle: number, r: number): string => `${(Math.sin(angle) * r).toFixed(1)} ${(-Math.cos(angle) * r).toFixed(1)}`;

/** Roda perintah. Frasa pertama di atas, lalu searah jarum jam. */
export class Wheel {
  readonly el: HTMLElement;
  private x = 0;
  private y = 0;
  private pick = -1;
  private readonly slices: SVGPathElement[];
  private readonly buttons: HTMLButtonElement[];
  private readonly hint = h("p", { class: "roda-petunjuk" });
  isOpen = false;

  constructor(private readonly send: (index: number) => void) {
    this.slices = PHRASES.map((_, i) => s("path", {
      class: "roda-iris", d: `M${at((i - 0.5) * STEP, 52)} L${at((i - 0.5) * STEP, 170)} A170 170 0 0 1 ${at((i + 0.5) * STEP, 170)} L${at((i + 0.5) * STEP, 52)} A52 52 0 0 0 ${at((i - 0.5) * STEP, 52)} Z`,
      onclick: () => this.choose(i)
    }));
    this.buttons = PHRASES.map((p, i) => h("button", {
      type: "button", class: "roda-tombol", onclick: () => this.choose(i), onpointerenter: () => this.select(i), onfocus: () => this.select(i),
      style: `left:${50 + Math.sin(i * STEP) * 33.500}%;top:${50 - Math.cos(i * STEP) * 33.500}%`
    }, h("span", { class: "roda-angka" }, String(i + 1)), p));
    this.el = h("div", { class: "roda-lapis", hidden: true, onpointerdown: (e: PointerEvent) => { if (e.target === this.el) this.close(); } },
      h("div", { class: "roda", role: "group", "aria-label": "Roda perintah" },
        s("svg", { viewBox: "-172 -172 344 344", "aria-hidden": "true" }, ...this.slices), ...this.buttons, this.hint));
  }

  open(touch: boolean): void {
    this.x = this.y = 0;
    this.isOpen = true;
    show(this.el, true);
    this.select(-1);
    text(this.hint, touch ? "Ketuk satu" : "Lepas Q untuk kirim");
  }

  close(): number {
    const pick = this.isOpen ? this.pick : -1;
    this.isOpen = false;
    show(this.el, false);
    return pick;
  }

  move(dx: number, dy: number): void {
    if (!this.isOpen) return;
    this.x += dx;
    this.y += dy;
    const r = Math.hypot(this.x, this.y);
    if (r > REACH) {
      this.x *= REACH / r;
      this.y *= REACH / r;
    }
    if (r < DEAD) return this.select(-1);
    const turn = Math.atan2(this.x, -this.y) + Math.PI * 2;
    this.select(Math.round(turn / STEP) % PHRASES.length);
  }

  key(e: KeyboardEvent): boolean {
    if (!this.isOpen) return false;
    if (e.key === "Escape") {
      this.close();
      return true;
    }
    const n = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
    if (!n) return false;
    this.choose(Number(n[1]) - 1);
    return true;
  }

  private choose(i: number): void {
    this.pick = -1;
    this.close();
    this.send(i);
  }

  private select(i: number): void {
    this.pick = i;
    this.slices.forEach((p, k) => cls(p, "terpilih", k === i));
    this.buttons.forEach((b, k) => cls(b, "terpilih", k === i));
  }
}
