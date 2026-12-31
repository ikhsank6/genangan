import { JAM, WET } from "../../shared/config.ts";
import { RUTE } from "../../shared/map.ts";
import { clockAt } from "../../shared/score.ts";
import type { HudModel, HudTeam, SettingsStore } from "../contracts.ts";
import { attr, clock, cls, h, s, show, style, text } from "./dom.ts";
import { icon } from "./icons.ts";
import { faceImage, setFace } from "./portraits.ts";
import { Tags } from "./tags.ts";

const REFRESH_MS = 85;
/** Petunjuk tombol hanya di awal permainan. */
const HINT_MS = 14_000;
/** Perkiraan setengah lebar satu huruf label di garis rute, piksel. Nama yang akan bertumpuk digabung. */
const HALF_LETTER = 4.3;
/** Spidometer: busur 220 derajat, tiap ruas 5 km/jam. */
const RUAS_LAJU = 12;
const KMH_PER_RUAS = 5;
function ruasLaju(i: number): SVGPathElement {
  const titik = (u: number): string => {
    const a = ((160 + (u / RUAS_LAJU) * 220) * Math.PI) / 180;
    return `${(64 + Math.cos(a) * 51).toFixed(1)} ${(64 + Math.sin(a) * 51).toFixed(1)}`;
  };
  return s("path", { d: `M${titik(i + 0.09)}A51 51 0 0 1 ${titik(i + 0.91)}` });
}
const KEYS: readonly (readonly [string, string])[] = [["A", ""], ["D", "belok"], ["Spasi", "rem"]];

const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** "0:42", tanpa nol di depan. */
const short = (ms: number): string => clock(ms).replace(/^0/, "");

interface Dot { el: HTMLElement; face: HTMLElement; word: HTMLElement }

/** Volume saat bunyi dinyalakan lagi dari keadaan nol. */
const DEFAULT_VOLUME = 0.8;

/** Jam dan poin di kiri atas, garis rute di tengah, spidometer di kanan bawah. Air naik dari bawah layar seiring basahnya mesin. Selain itu layarnya milik jalan. */
export class Hud {
  readonly el: HTMLElement;
  readonly tags = new Tags();
  private lastDraw = -Infinity;
  private hintUntil = 0;

  private readonly time = h("b", {});
  private readonly due = h("span", {});
  private readonly watch = h("p", { class: "jam", role: "timer", "aria-label": "Jam" }, this.time, this.due);
  private readonly dots = new Map<string, Dot>();
  private readonly track = h("div", { class: "rute", role: "img" });
  private readonly points = h("b", {});
  private readonly combo = h("i", {});
  private readonly tally = h("p", { class: "poin" }, this.points, h("span", {}, "poin"), this.combo);
  private readonly place = h("b", {});
  private readonly ahead = h("span", {});
  private readonly speed = h("b", {});
  private readonly lit = Array.from({ length: RUAS_LAJU }, (_, i) => ruasLaju(i));
  private readonly pace = h("p", { class: "laju" }, s("svg", { viewBox: "0 0 128 92", "aria-hidden": "true" }, ...this.lit), this.speed, h("span", {}, "km/j"));
  private readonly sound = h("button", { type: "button", class: "bulat" });
  private volume = DEFAULT_VOLUME;
  private readonly left = h("p", { class: "sisa" });

  private readonly water: HTMLElement;
  private readonly surface = h("div", { class: "genang-isi" });
  private readonly word = h("strong", { class: "genang-kata" });
  private readonly goal = h("p", { class: "genang-batas" }, h("span", {}, "Mesin hidup kalau airnya sampai garis ini"));

  private readonly tujuan = h("span", { class: "tujuan" });
  private readonly promptText = h("span", {});
  private readonly prompt = h("p", { class: "ajakan", hidden: true }, h("kbd", {}, "Spasi"), this.promptText);
  private readonly hint = h("p", { class: "petunjuk", hidden: true }, ...KEYS.map(([key, what]) => h("span", {}, h("kbd", {}, key), what)));
  private readonly link = h("p", { class: "sambung", role: "status", hidden: true });
  private readonly mic = h("p", { class: "mik", hidden: true });
  /** Dibacakan pembaca layar saat berubah. */
  private readonly voice = h("p", { class: "hanya-pembaca", role: "alert" });

  /** Sudut layar yang dihindari label nama. */
  readonly corners: readonly HTMLElement[];

  constructor(openMenu: () => void, settings: SettingsStore) {
    this.sound.addEventListener("click", () => {
      const { volume } = settings.get();
      if (volume > 0) this.volume = volume;
      settings.set({ volume: volume > 0 ? 0 : this.volume });
    });
    const loud = (): void => {
      const on = settings.get().volume > 0;
      this.sound.replaceChildren(icon(on ? "bicara" : "bisu"));
      attr(this.sound, "aria-label", on ? "Matikan suara" : "Nyalakan suara");
    };
    loud();
    settings.subscribe(loud);
    const top = h("header", { class: "atas" },
      h("div", { class: "atas-kiri" }, this.watch, this.tally),
      h("div", { class: "atas-tengah" }, h("div", { class: "rute-baris" }, this.track, this.tujuan), h("p", { class: "tempat" }, this.place, this.ahead), this.left),
      h("div", { class: "atas-kanan" }, this.sound, h("button", { type: "button", class: "bulat", "aria-label": "Jeda dan menu", "aria-keyshortcuts": "Escape", onclick: openMenu }, icon("jeda"))));
    this.water = h("section", { class: "genang", role: "meter", "aria-label": "Air di mesin", "aria-valuemin": "0", "aria-valuemax": "100", hidden: true },
      h("i", { class: "duga" }), this.surface, this.goal, this.word);
    // Dua panjang gelombang sebelah-menyebelah, supaya bisa digeser terus tanpa sambungan.
    this.surface.append(s("svg", { viewBox: "0 0 1600 24", preserveAspectRatio: "none", "aria-hidden": "true" },
      s("path", { d: `M0 12${"q50 -14 100 0t100 0".repeat(8)}V24H0z` }), s("path", { class: "buih", d: `M0 12${"q50 -14 100 0t100 0".repeat(8)}` })));
    this.corners = [top];
    this.el = h("div", { class: "hud", hidden: true }, this.water, top, h("div", { class: "bawah" }, this.link, this.mic, this.prompt), this.pace, this.hint, this.voice);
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
    this.drawTop(m);
    this.drawWater(m);
    this.drawPrompt(m, now);
    return true;
  }

  private drawTop(m: HudModel): void {
    const at = m.arrivedMs || m.elapsedMs;
    const late = at - JAM.parMs;
    text(this.time, clockAt(at));
    text(this.due, m.arrivedMs ? "kamu tiba" : late > 0 ? `telat ${short(late)}` : "ditunggu 19.00");
    cls(this.watch, "telat", late > 0);
    text(this.points, m.points.toLocaleString("id-ID"));
    text(this.tujuan, RUTE.tujuan);
    text(this.place, m.place);
    text(this.ahead, m.ahead && !m.arrivedMs ? `${m.ahead.name}${m.ahead.metres ? ` ${m.ahead.metres} m` : ""}` : "");
    text(this.speed, String(m.speed));
    this.lit.forEach((ruas, i) => cls(ruas, "nyala", m.speed > i * KMH_PER_RUAS));
    show(this.combo, m.combo > 1);
    text(this.combo, `x${m.combo}`);
    // Hanya saat waktunya benar-benar terbatas, atau saat menunggu yang lain.
    const rest = m.leftMs > 0 ? `${m.leftWhy} ${short(m.leftMs)}` : "";
    show(this.left, rest !== "" || m.arrivedMs > 0);
    text(this.left, m.arrivedMs > 0 ? ["Menunggu yang lain", rest.toLowerCase()].filter(Boolean).join(", ") : rest);
    for (const t of m.team) this.drawDot(t);
    this.nameDots(m.team);
    cls(this.el, "ramai", m.team.length > 1);
    for (const [id, dot] of this.dots) {
      if (m.team.some((t) => t.id === id)) continue;
      dot.el.remove();
      this.dots.delete(id);
    }
    const me = m.team.find((t) => t.me);
    if (me) this.track.setAttribute("aria-label", `${m.place}, ${Math.round(me.progress * 100)} persen perjalanan`);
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
    cls(dot.el, "genting", t.doing === "mogok");
    cls(dot.el, "bicara", t.speaking && !t.muted);
  }

  /** Nama teman di bawah wajahnya. Yang berdekatan digabung menjadi satu label supaya tidak bertumpuk. */
  private nameDots(team: readonly HudTeam[]): void {
    const width = this.track.clientWidth;
    let lead: { word: HTMLElement; at: number; names: string[] } | null = null;
    for (const t of team.filter((x) => !x.me).sort((a, b) => a.progress - b.progress)) {
      const { word } = this.dots.get(t.id)!;
      const name = [t.name, t.doing].filter(Boolean).join(" ");
      if (lead && (t.progress - lead.at) * width < (lead.names.join(", ").length + name.length + 5) * HALF_LETTER) {
        lead.names.push(name);
        text(lead.word, lead.names.join(", "));
        text(word, "");
        continue;
      }
      lead = { word, at: t.progress, names: [name] };
      text(word, name);
      cls(word, "awal", t.progress < 0.25);
      cls(word, "akhir", t.progress > 0.75);
    }
  }

  private drawWater(m: HudModel): void {
    const stalled = m.mode === "mogok";
    // Gerobak dan perahu tidak punya mesin, jadi layarnya tidak pernah tergenang.
    show(this.water, m.haul > 0 || (m.engine && (m.wet > 1 || m.soaking || m.shield > 0)));
    style(this.water, "--isi", (Math.min(100, m.wet) / 100).toFixed(3));
    this.water.setAttribute("aria-valuenow", String(Math.round(m.wet)));
    text(this.word, stalled ? "Mogok" : m.haul > 0 ? `Diangkut gerobak ${Math.ceil(m.haul)} detik` : m.shield > 0 ? `Terlindung ${Math.ceil(m.shield)} detik` : m.soaking ? "Mesin kemasukan air" : "");
    cls(this.water, "mogok", stalled);
    cls(this.water, "aman", !stalled && (m.haul > 0 || m.shield > 0));
    show(this.goal, stalled);
    style(this.goal, "--batas", (WET.startBelow / 100).toFixed(2));
    const mic = m.mic === "bicara" ? "Kamu sedang bicara" : m.mic === "gagal" ? "Mikrofon gagal" : "";
    show(this.mic, mic !== "");
    text(this.mic, mic);
    text(this.voice, stalled ? "Mesin mogok. Tekan spasi berulang untuk menghidupkannya." : m.wave ? "Ada ombak, rem." : "");
  }

  private drawPrompt(m: HudModel, now: number): void {
    const { prompt } = m;
    show(this.prompt, prompt !== null || m.wave);
    text(this.promptText, prompt === null ? "Ombak! Pelan" : prompt.kind === "bantu" ? `Bantu ${prompt.name}` : "Ketuk terus, buang airnya");
    if (m.countdownMs > 0 || !this.hintUntil) this.hintUntil = now + HINT_MS;
    show(this.hint, now < this.hintUntil && prompt === null && !m.wave && m.arrivedMs === 0);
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
