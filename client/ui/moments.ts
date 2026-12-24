import type { CutIn } from "../contracts.ts";
import { h, show, style, text } from "./dom.ts";
import { faceImage, setFace } from "./portraits.ts";
import { Sunk } from "./water.ts";

const CUT_MS = 1400;
const COOLDOWN_MS = 8000;
const CHAPTER_MS = 2000;

/** Kejadian besar yang lewat sebentar: potongan kejadian, kartu babak, dan hitung mundur. Tidak ada yang menghalangi klik. */
export class Moments {
  readonly el: HTMLElement;
  private readonly cut: HTMLElement;
  private readonly face = faceImage();
  private readonly word = h("strong", {});
  private readonly line = h("span", {});
  private readonly last = new Map<string, number>();
  private cutTimer = 0;
  private readonly card: HTMLElement;
  private readonly cardNumber = h("span", { class: "babak-angka", "aria-hidden": "true" });
  private readonly cardName = h("strong", { class: "bilah" });
  private cardTimer = 0;
  private readonly count = new Sunk("hitung-angka");
  private readonly countBox: HTMLElement;

  constructor() {
    this.cut = h("div", { class: "potongan", role: "status", hidden: true }, h("span", { class: "wajah" }, this.face), h("p", {}, this.word, this.line));
    this.card = h("div", { class: "babak", role: "status", hidden: true }, this.cardNumber, this.cardName);
    this.countBox = h("div", { class: "hitung", role: "status", hidden: true }, this.count.el);
    this.el = h("div", { class: "kejadian" }, this.card, this.cut, this.countBox);
  }

  cutIn(c: CutIn): void {
    const now = performance.now();
    if (!this.cut.hidden || now - (this.last.get(c.kind) ?? -Infinity) < COOLDOWN_MS) return;
    this.last.set(c.kind, now);
    setFace(this.face, c.color, c.helmet, c.mood);
    this.cut.style.setProperty("--warna", c.color);
    this.cut.dataset.nada = c.tone;
    text(this.word, c.word);
    text(this.line, c.text);
    show(this.cut, true);
    this.cutTimer = window.setTimeout(() => show(this.cut, false), CUT_MS);
  }

  chapter(id: number, name: string): void {
    clearTimeout(this.cardTimer);
    text(this.cardNumber, String(id));
    text(this.cardName, name);
    show(this.card, true);
    this.cardTimer = window.setTimeout(() => show(this.card, false), CHAPTER_MS);
  }

  /** Air turun sekali untuk tiap angka. */
  countdown(ms: number): void {
    show(this.countBox, ms > 0);
    if (ms <= 0) return;
    this.count.text(String(Math.ceil(ms / 1000)));
    this.count.level((ms % 1000) / 1000);
  }

  clear(): void {
    clearTimeout(this.cutTimer);
    clearTimeout(this.cardTimer);
    this.last.clear();
    show(this.cut, false);
    show(this.card, false);
    this.countdown(0);
    style(this.cut, "--warna", "transparent");
  }
}
