import { RUTE } from "../../shared/map.ts";
import { kejadianDi, type Penunggu } from "./cerita.ts";
import { h, show, text } from "./dom.ts";
import { balon, rambu } from "./layar.ts";

const CHAPTER_MS = 3000;
const REPLY_MS = 1400;
const CHAT_MS = 5000;
const SCORE_MS = 1100;
const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** Rambu nama jalan, pesan dari yang menunggu, poin yang baru didapat, dan hitung mundur. Tidak ada yang menghalangi klik. */
export class Moments {
  readonly el: HTMLElement;
  /** Ditaruh di antrean kabar, supaya tidak menimpa kabar lain. */
  readonly chat: HTMLElement;
  private readonly name = h("strong", {});
  private readonly line = h("span", {});
  private readonly card = h("div", { class: "nama-jalan", role: "status", hidden: true }, rambu(this.name, this.line));
  private readonly target = h("strong", {});
  /** Yang ingin dicapai, dibaca sambil menunggu hitungan. */
  private readonly goal = h("div", { class: "nama-jalan", role: "status", hidden: true },
    rambu(this.target, h("span", {}, "Lewat jalan mana pun boleh. Kamu tinggal belok.")));
  private readonly who = h("span", {});
  private readonly ask = h("span", {});
  private readonly reply = h("p", { class: "balon balon-saya", hidden: true });
  private readonly count = h("strong", { class: "hitung", role: "status", hidden: true });
  private readonly score = h("p", { class: "skor-baru", hidden: true });
  private timers: number[] = [];
  private scoreTimer = 0;

  constructor() {
    this.chat = h("div", { class: "percakapan", role: "status", hidden: true }, balon(this.who, this.ask), this.reply);
    this.el = h("div", { class: "kejadian" }, this.card, this.goal, this.score, this.count);
  }

  /** Tempat kabar sedang dipakai rambu atau percakapan. */
  get busy(): boolean {
    return !this.card.hidden || !this.goal.hidden || !this.chat.hidden;
  }

  private later(ms: number, run: () => void): void {
    this.timers.push(window.setTimeout(run, ms));
  }

  chapter(id: number, name: string, who: Penunggu | null): void {
    this.stop();
    text(this.name, name);
    text(this.line, kejadianDi(id).singkat);
    show(this.card, true);
    const chat = who?.jalan[id];
    this.later(CHAPTER_MS, () => {
      show(this.card, false);
      if (!who || !chat) return;
      text(this.who, who.nama);
      text(this.ask, chat.tanya);
      text(this.reply, chat.jawab);
      show(this.chat, true);
      this.later(REPLY_MS, () => show(this.reply, true));
      this.later(CHAT_MS, () => this.stop());
    });
  }

  scored(label: string, points: number, combo: number): void {
    clearTimeout(this.scoreTimer);
    this.score.replaceChildren(h("span", {}, label), h("b", {}, `+${points}`), combo > 1 ? h("i", {}, `x${combo}`) : "");
    show(this.score, true);
    if (!calm.matches) this.score.animate([{ transform: "translate(-50%, 14px) scale(.8)", opacity: 0 }, { transform: "translate(-50%, 0) scale(1)", opacity: 1 }], { duration: 160, easing: "ease-out" });
    this.scoreTimer = window.setTimeout(() => show(this.score, false), SCORE_MS);
  }

  countdown(ms: number): void {
    show(this.count, ms > 0);
    show(this.goal, ms > 0);
    if (ms <= 0) return;
    text(this.count, String(Math.ceil(ms / 1000)));
    text(this.target, `${RUTE.tujuan} sebelum 19.00`);
  }

  private stop(): void {
    this.timers.forEach(clearTimeout);
    this.timers = [];
    show(this.card, false);
    show(this.chat, false);
    show(this.reply, false);
  }

  clear(): void {
    this.stop();
    clearTimeout(this.scoreTimer);
    show(this.score, false);
    this.countdown(0);
  }
}
