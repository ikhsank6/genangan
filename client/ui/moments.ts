import { CHAPTER_STORY } from "./cerita.ts";
import { h, show, text } from "./dom.ts";

const CHAPTER_MS = 2600;

/** Spanduk nama jalan saat masuk babak baru, dan hitung mundur. Tidak ada yang menghalangi klik. */
export class Moments {
  readonly el: HTMLElement;
  private readonly name = h("strong", {});
  private readonly line = h("span", {});
  private readonly card = h("p", { class: "kain spanduk", role: "status", hidden: true }, this.name, this.line);
  private readonly count = h("strong", { class: "hitung", role: "status", hidden: true });
  private timer = 0;

  constructor() {
    this.el = h("div", { class: "kejadian" }, this.card, this.count);
  }

  chapter(id: number, name: string): void {
    clearTimeout(this.timer);
    text(this.name, name);
    text(this.line, CHAPTER_STORY[id] ?? "");
    show(this.card, true);
    this.timer = window.setTimeout(() => show(this.card, false), CHAPTER_MS);
  }

  countdown(ms: number): void {
    show(this.count, ms > 0);
    if (ms > 0) text(this.count, String(Math.ceil(ms / 1000)));
  }

  clear(): void {
    clearTimeout(this.timer);
    show(this.card, false);
    this.countdown(0);
  }
}
