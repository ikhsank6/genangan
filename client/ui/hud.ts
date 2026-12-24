import type { HudModel, HudTeam } from "../contracts.ts";
import { button, clock, cls, h, show, style, text } from "./dom.ts";
import { icon } from "./icons.ts";
import { faceImage, setFace } from "./portraits.ts";
import { Tags } from "./tags.ts";

const REFRESH_MS = 85;
/** Petunjuk tombol hanya di awal permainan. */
const HINT_MS = 20_000;
/** Mendekati batas mesin, angka airnya menguning. */
const NEAR = 0.8;
const KEYS: readonly (readonly [string, string])[] = [["W A S D", "jalan"], ["Spasi", "lompat"], ["E", "bantu atau klakson"]];

const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** "0:42", tanpa nol di depan. */
const short = (ms: number): string => clock(ms).replace(/^0/, "");

/** Tulisan di layar lebar, ikon di layar sentuh. */
const corner = (label: string, name: "peta" | "menu", open: () => void, key: string): HTMLButtonElement => {
  const el = button("", open, "gelap", { "aria-label": label, "aria-keyshortcuts": key });
  el.append(icon(name), h("span", {}, label));
  return el;
};

interface MateRow { el: HTMLElement; face: HTMLImageElement; name: HTMLElement; doing: HTMLElement }

/** Empat sudut tanpa panel. Tengah layar kosong, kecuali saat ada yang bisa dibantu. */
export class Hud {
  readonly el: HTMLElement;
  readonly tags = new Tags();
  private lastDraw = -Infinity;
  private hintUntil = 0;

  private readonly place = h("strong", {});
  private readonly next = h("span", {});
  private readonly track = h("i", { class: "jalur" });
  private readonly cargo = h("span", {});
  private readonly time = h("span", {});
  private readonly lastCall = h("b", { class: "sisa" });

  private readonly depth = h("strong", { class: "dalam" });
  private readonly word = h("span", { class: "kata" });
  private readonly wet = h("i", { class: "ruas" });
  private readonly wetRow = h("p", { class: "basah" }, h("span", {}, "Basah"), this.wet, this.word);
  private readonly speed = h("p", { class: "laju" });

  private readonly mates = new Map<string, MateRow>();
  private readonly team = h("ul", { class: "regu", "aria-label": "Teman" });
  private readonly mic = h("p", { class: "mik", hidden: true });

  private readonly promptText = h("span", {});
  private readonly prompt = h("p", { class: "ajakan", hidden: true }, h("kbd", {}, "E"), this.promptText);
  private readonly hint = h("p", { class: "petunjuk", hidden: true }, ...KEYS.map(([key, what]) => h("span", {}, h("kbd", {}, key), what)));
  private readonly link = h("p", { class: "sambung", role: "status", hidden: true });
  /** Dibacakan pembaca layar saat berubah. */
  private readonly voice = h("p", { class: "hanya-pembaca", role: "alert" });

  /** Sudut layar yang dihindari label nama. `water` juga jadi patokan letak obrolan. */
  readonly corners: readonly HTMLElement[];
  readonly water: HTMLElement;

  constructor(openMap: () => void, openMenu: () => void) {
    const road = h("header", { class: "jalan" }, this.place, this.next, this.track, h("p", {}, this.cargo, this.time, this.lastCall));
    this.water = h("section", { class: "air", "aria-label": "Air" }, this.depth, this.wetRow, this.speed);
    const crew = h("section", { class: "kanan" }, h("nav", { "aria-label": "Menu" },
      corner("Peta", "peta", openMap, "M"), corner("Menu", "menu", openMenu, "Escape")), this.team, this.mic);
    this.corners = [road, this.water, crew];
    this.el = h("div", { class: "hud", hidden: true }, road, crew, this.water, h("div", { class: "bawah" }, this.link, this.prompt), this.hint, this.voice);
    // Tiap ketukan E terasa di layar. Menahan tombolnya mengirim ulang kejadian ini.
    addEventListener("keydown", (e) => { if (e.code === "KeyE") this.tap(); });
  }

  /** `playing` = false di lobi: hanya label nama dan sambungan yang tampil. */
  draw(m: HudModel, now: number, playing: boolean): boolean {
    this.tags.draw(m.tags);
    if (now - this.lastDraw < REFRESH_MS) return false;
    this.lastDraw = now;
    cls(this.el, "di-lobi", !playing);
    show(this.link, m.link === "menyambung");
    text(this.link, m.link === "menyambung" ? "Menyambung ulang." : "");
    if (!playing) return true;
    this.drawRoad(m);
    this.drawWater(m);
    this.drawTeam(m);
    this.drawPrompt(m, now);
    return true;
  }

  private drawRoad(m: HudModel): void {
    const done = m.arrivedMs > 0;
    text(this.place, done ? "Kamu sudah sampai" : m.place);
    text(this.next, done ? "Menunggu yang lain" : m.next ? `${m.next.name} ${Math.round(m.next.meters)} m` : "");
    style(this.track, "--isi", `${(Math.min(1, Math.max(0, m.progress)) * 100).toFixed(1)}%`);
    text(this.cargo, `Titipan ${m.score}/${m.total}`);
    show(this.cargo, m.total > 0);
    text(this.time, clock(m.elapsedMs));
    // Setelah orang pertama sampai, yang penting tinggal sisa waktunya.
    show(this.time, m.lastCallMs <= 0);
    show(this.lastCall, m.lastCallMs > 0);
    text(this.lastCall, m.lastCallMs > 0 ? `Sisa ${short(m.lastCallMs)}` : "");
  }

  private drawWater(m: HudModel): void {
    const { limit } = m;
    const depth = Math.max(0, m.depth);
    text(this.depth, `${Math.round(depth * 100)} cm`);
    const over = limit !== null && depth > limit;
    const danger = m.mode !== "jalan" || over;
    text(this.word, m.mode === "mogok" ? "mogok" : m.mode === "nyangkut" ? "nyangkut" : limit === null ? "" : over ? (m.shield > 0 ? `terlindung ${Math.ceil(m.shield)} dtk` : "kemasukan air") : "aman");
    cls(this.word, "bahaya", danger && !(m.mode === "jalan" && m.shield > 0));
    cls(this.depth, "dekat", limit !== null && depth >= limit * NEAR);
    // Gerobak dan perahu tidak punya mesin, jadi tidak punya bar. Barisnya hanya muncul saat ada kata.
    cls(this.wetRow, "tanpa-mesin", limit === null);
    show(this.wetRow, limit !== null || this.word.textContent !== "");
    style(this.wet, "--isi", String(Math.min(10, Math.max(0, Math.ceil(m.wet / 10)))));
    cls(this.wetRow, "naik", over || m.mode === "mogok");
    text(this.speed, `${Math.round(Math.abs(m.speed))} km/jam`);
    if (m.mode === "mogok") {
      if (this.voice.textContent === "") this.voice.textContent = "Mesin mogok. Tekan E berulang untuk menghidupkannya.";
    } else if (this.voice.textContent) this.voice.textContent = "";
  }

  private drawTeam(m: HudModel): void {
    for (const t of m.team) if (!t.me) this.drawMate(t);
    for (const [id, row] of this.mates) {
      if (m.team.some((t) => t.id === id)) continue;
      row.el.remove();
      this.mates.delete(id);
    }
    const mic = m.mic === "bicara" ? "Kamu sedang bicara" : m.mic === "gagal" ? "Mikrofon gagal" : "";
    show(this.mic, mic !== "");
    text(this.mic, mic);
  }

  private drawMate(t: HudTeam): void {
    let row = this.mates.get(t.id);
    if (!row) {
      const face = faceImage();
      const name = h("b", {});
      const doing = h("span", {});
      row = { el: h("li", {}, h("p", {}, name, doing), h("span", { class: "wajah-petak" }, face)), face, name, doing };
      this.mates.set(t.id, row);
      this.team.append(row.el);
    }
    setFace(row.face, t.color, t.lost ? "capek" : t.mood);
    style(row.el, "--warna", t.color);
    text(row.name, t.name);
    text(row.doing, t.speaking && !t.muted && !t.lost ? "bicara" : t.doing);
    cls(row.el, "putus", t.lost);
  }

  private drawPrompt(m: HudModel, now: number): void {
    show(this.prompt, m.prompt !== null);
    text(this.promptText, m.prompt === null ? "" : m.prompt.kind === "bantu" ? `Bantu ${m.prompt.name}` : "Hidupkan mesin");
    if (m.countdownMs > 0 || !this.hintUntil) this.hintUntil = now + HINT_MS;
    show(this.hint, now < this.hintUntil && m.prompt === null && m.arrivedMs === 0);
  }

  /** Membesar sedikit tiap ketukan. */
  tap(): void {
    if (this.prompt.hidden || calm.matches) return;
    this.prompt.animate([{ transform: "scale(1.16)" }, { transform: "scale(1)" }], { duration: 120, easing: "ease-out" });
  }

  /** Permainan baru: petunjuk tombol ditampilkan lagi. */
  begin(): void {
    this.hintUntil = 0;
  }

  clear(): void {
    this.tags.clear();
    this.team.replaceChildren();
    this.mates.clear();
    this.lastDraw = -Infinity;
  }
}
