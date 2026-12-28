import type { HudModel, HudTeam } from "../contracts.ts";
import { button, clock, cls, h, s, show, style, text } from "./dom.ts";
import { faceImage, setFace } from "./portraits.ts";
import { Tags } from "./tags.ts";
import { WET } from "../../shared/config.ts";

const REFRESH_MS = 85;
/** Petunjuk tombol hanya di awal permainan. */
const HINT_MS = 14_000;
const KEYS: readonly (readonly [string, string])[] = [["A", ""], ["D", "belok"], ["Spasi", "lompat"]];

const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** "0:42", tanpa nol di depan. */
const short = (ms: number): string => clock(ms).replace(/^0/, "");

interface Dot { el: HTMLElement; face: HTMLImageElement; word: HTMLElement }

/** Garis rute di atas, dan air yang naik dari bawah layar seiring basahnya mesin. Selain itu layarnya milik jalan. */
export class Hud {
  readonly el: HTMLElement;
  readonly tags = new Tags();
  private lastDraw = -Infinity;
  private hintUntil = 0;

  private readonly dots = new Map<string, Dot>();
  private readonly track = h("div", { class: "rute", role: "img" });
  private readonly place = h("p", { class: "tempat" });
  private readonly cargo = h("p", { class: "titipan" });
  private readonly left = h("p", { class: "sisa" });

  private readonly water: HTMLElement;
  private readonly surface = h("div", { class: "genang-isi" });
  private readonly word = h("strong", { class: "genang-kata" });
  private readonly goal = h("p", { class: "genang-batas" }, h("span", {}, "Mesin hidup kalau airnya sampai garis ini"));

  private readonly promptText = h("span", {});
  private readonly prompt = h("p", { class: "ajakan", hidden: true }, h("kbd", {}, "Spasi"), this.promptText);
  private readonly hint = h("p", { class: "petunjuk", hidden: true }, ...KEYS.map(([key, what]) => h("span", {}, h("kbd", {}, key), what)));
  private readonly link = h("p", { class: "sambung", role: "status", hidden: true });
  private readonly mic = h("p", { class: "mik", hidden: true });
  /** Dibacakan pembaca layar saat berubah. */
  private readonly voice = h("p", { class: "hanya-pembaca", role: "alert" });

  /** Sudut layar yang dihindari label nama. */
  readonly corners: readonly HTMLElement[];

  constructor(openMenu: () => void) {
    const top = h("header", { class: "atas" }, this.track, h("div", { class: "atas-baris" }, this.place, this.left, this.cargo, button("Menu", openMenu, "gelap", { "aria-keyshortcuts": "Escape" })));
    this.water = h("section", { class: "genang", role: "meter", "aria-label": "Air di mesin", "aria-valuemin": "0", "aria-valuemax": "100", hidden: true },
      h("i", { class: "duga" }), this.surface, this.goal, this.word);
    // Dua panjang gelombang sebelah-menyebelah, supaya bisa digeser terus tanpa sambungan.
    this.surface.append(s("svg", { viewBox: "0 0 1600 24", preserveAspectRatio: "none", "aria-hidden": "true" },
      s("path", { d: `M0 12${"q50 -14 100 0t100 0".repeat(8)}V24H0z` }), s("path", { class: "buih", d: `M0 12${"q50 -14 100 0t100 0".repeat(8)}` })));
    this.corners = [top];
    this.el = h("div", { class: "hud", hidden: true }, this.water, top, h("div", { class: "bawah" }, this.link, this.mic, this.prompt, this.hint), this.voice);
    // Tiap ketukan terasa di layar.
    addEventListener("keydown", (e) => { if (e.code === "Space" || e.code === "KeyE") this.tap(); });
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
    this.drawRoute(m);
    this.drawWater(m);
    this.drawPrompt(m, now);
    return true;
  }

  private drawRoute(m: HudModel): void {
    text(this.place, m.arrivedMs > 0 ? "Sampai. Menunggu yang lain" : m.place);
    text(this.cargo, `Titipan ${m.score}/${m.total}`);
    show(this.cargo, m.total > 0);
    // Hanya saat waktunya benar-benar terbatas.
    show(this.left, m.leftMs > 0);
    text(this.left, m.leftMs > 0 ? `${m.leftWhy} ${short(m.leftMs)}` : "");
    for (const t of m.team) this.drawDot(t);
    for (const [id, dot] of this.dots) {
      if (m.team.some((t) => t.id === id)) continue;
      dot.el.remove();
      this.dots.delete(id);
    }
    const me = m.team.find((t) => t.me);
    if (me) this.track.setAttribute("aria-label", `Perjalanan ${Math.round(me.progress * 100)} persen`);
  }

  private drawDot(t: HudTeam): void {
    let dot = this.dots.get(t.id);
    if (!dot) {
      const face = faceImage();
      const word = h("span", {});
      dot = { el: h("div", { class: `titik${t.me ? " saya" : ""}` }, h("span", { class: "wajah" }, face), word), face, word };
      this.dots.set(t.id, dot);
      this.track.append(dot.el);
    }
    setFace(dot.face, t.color, t.lost ? "capek" : t.mood);
    style(dot.el, "--warna", t.color);
    style(dot.el, "left", `${(Math.min(1, Math.max(0, t.progress)) * 100).toFixed(1)}%`);
    text(dot.word, t.me ? "" : [t.name, t.doing].filter(Boolean).join(" "));
    cls(dot.el, "genting", t.doing === "mogok");
    cls(dot.el, "bicara", t.speaking && !t.muted);
  }

  private drawWater(m: HudModel): void {
    const stalled = m.mode === "mogok";
    // Gerobak dan perahu tidak punya mesin, jadi layarnya tidak pernah tergenang.
    show(this.water, m.engine && (m.wet > 1 || m.soaking));
    style(this.water, "--isi", (Math.min(100, m.wet) / 100).toFixed(3));
    this.water.setAttribute("aria-valuenow", String(Math.round(m.wet)));
    text(this.word, stalled ? "Mogok" : m.shield > 0 ? `Terlindung ${Math.ceil(m.shield)} detik` : m.soaking ? "Mesin kemasukan air" : "");
    cls(this.water, "mogok", stalled);
    show(this.goal, stalled);
    style(this.goal, "--batas", (WET.startBelow / 100).toFixed(2));
    const mic = m.mic === "bicara" ? "Kamu sedang bicara" : m.mic === "gagal" ? "Mikrofon gagal" : "";
    show(this.mic, mic !== "");
    text(this.mic, mic);
    if (!stalled) this.voice.textContent = "";
    else if (this.voice.textContent === "") this.voice.textContent = "Mesin mogok. Tekan spasi berulang untuk menghidupkannya.";
  }

  private drawPrompt(m: HudModel, now: number): void {
    show(this.prompt, m.prompt !== null);
    text(this.promptText, m.prompt === null ? "" : m.prompt.kind === "bantu" ? `Bantu ${m.prompt.name}` : "Ketuk terus, buang airnya");
    if (m.countdownMs > 0 || !this.hintUntil) this.hintUntil = now + HINT_MS;
    show(this.hint, now < this.hintUntil && m.prompt === null && m.arrivedMs === 0);
  }

  /** Membesar sedikit tiap ketukan. */
  private tap(): void {
    if (this.prompt.hidden || calm.matches) return;
    this.prompt.firstElementChild!.animate([{ transform: "translateY(4px)" }, { transform: "none" }], { duration: 120, easing: "ease-out" });
  }

  /** Permainan baru: petunjuk tombol ditampilkan lagi. */
  begin(): void {
    this.hintUntil = 0;
  }

  clear(): void {
    this.tags.clear();
    this.track.replaceChildren();
    this.dots.clear();
    this.lastDraw = -Infinity;
  }
}

