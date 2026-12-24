import type { CutIn } from "../contracts.ts";
import { CHAPTER_STORY } from "./cerita.ts";
import { h, show, style, text } from "./dom.ts";
import { faceImage, setFace } from "./portraits.ts";

const CUT_MS = 1400;
const COOLDOWN_MS = 8000;
/** Cukup untuk membaca satu kalimat pendek. */
const CHAPTER_MS = 2600;

/** Kejadian besar yang lewat sebentar: potongan kejadian, kartu babak, dan hitung mundur. Tidak ada yang menghalangi klik. */
export class Moments {
  readonly el: HTMLElement;
  private readonly cut: HTMLElement;
  private readonly face = faceImage();
  private readonly word = h("strong", { class: "raksasa" });
  private readonly line = h("span", {});
  private readonly last = new Map<string, number>();
  private cutTimer = 0;
  private readonly card: HTMLElement;
  private readonly cardName = h("strong", { class: "raksasa" });
  private readonly cardLine = h("span", {});
  private cardTimer = 0;
  private readonly count = h("strong", { class: "hitung raksasa", role: "status", hidden: true });

  constructor() {
    this.cut = h("div", { class: "potongan", role: "status", hidden: true }, h("p", {}, this.word, this.line), h("span", { class: "wajah-petak" }, this.face));
    this.card = h("p", { class: "babak", role: "status", hidden: true }, this.cardName, this.cardLine);
    this.el = h("div", { class: "kejadian" }, this.card, this.cut, this.count);
  }

  cutIn(c: CutIn): void {
    const now = performance.now();
    if (!this.cut.hidden || now - (this.last.get(c.kind) ?? -Infinity) < COOLDOWN_MS) return;
    this.last.set(c.kind, now);
    setFace(this.face, c.color, c.mood);
    this.cut.dataset.nada = c.tone;
    style(this.cut, "--warna", c.color);
    text(this.word, c.word);
    text(this.line, c.text);
    show(this.cut, true);
    this.cutTimer = window.setTimeout(() => show(this.cut, false), CUT_MS);
  }

  chapter(id: number, name: string): void {
    clearTimeout(this.cardTimer);
    text(this.cardName, name);
    text(this.cardLine, CHAPTER_STORY[id] ?? "");
    show(this.card, true);
    this.cardTimer = window.setTimeout(() => show(this.card, false), CHAPTER_MS);
  }

  countdown(ms: number): void {
    show(this.count, ms > 0);
    if (ms > 0) text(this.count, String(Math.ceil(ms / 1000)));
  }

  clear(): void {
    clearTimeout(this.cutTimer);
    clearTimeout(this.cardTimer);
    this.last.clear();
    show(this.cut, false);
    show(this.card, false);
    this.countdown(0);
  }
}
