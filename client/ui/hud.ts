import { rupiah, TOOLS } from "../../shared/config.ts";
import { FINISH_S, SECTORS, sectorAt } from "../../shared/map.ts";
import type { HudModel, HudTag, HudTeam } from "../contracts.ts";
import { attr, button, clock, cls, h, ponco, s, show, style, text, tint } from "./dom.ts";
import { WaterGauge } from "./gauge.ts";
import { icon, MARK_WORD } from "./icons.ts";
import { faceImage, setFace } from "./portraits.ts";
import { Sunk } from "./water.ts";

const REFRESH_MS = 85;
/** Setengah tinggi label ditambah jarak napas. */
const TAG_HALF = 22;

/** Area layar yang tidak tertutup panel. `left` dan `right` = batas atas dan bawah di tiap sisi. */
export interface FreeArea { from: number; to: number; left: readonly [number, number]; right: readonly [number, number] }

const MIC_WORD: Record<HudModel["mic"], string> = { mati: "Mikrofon mati", siap: "Mikrofon siap", bicara: "Kamu sedang bicara", gagal: "Mikrofon gagal", "tidak-ada": "" };

interface MateRow { el: HTMLElement; face: HTMLImageElement; name: HTMLElement; doing: HTMLElement; talk: SVGSVGElement }
interface TagRow { el: HTMLElement; say: HTMLElement; name: HTMLElement; extra: HTMLElement; arrow: SVGSVGElement; mark: HTMLElement; markName: string }

/** Umbul-umbul rute: bawah = Pos Siaga, atas = flyover. */
class RouteBanner {
  readonly el: HTMLElement;
  private readonly pins = new Map<string, { el: HTMLElement; icon: SVGSVGElement }>();
  private readonly field = h("div", { class: "umbul-jalur" });
  private readonly percent = h("b", {});

  constructor() {
    this.field.append(...SECTORS.map((q) => h("i", { style: `bottom:${((q.from / FINISH_S) * 100).toFixed(1)}%` }, String(q.id))));
    this.el = h("div", { class: "umbul", role: "progressbar", "aria-label": "Perjalanan ke flyover", "aria-valuemin": 0, "aria-valuemax": 100 },
      s("svg", { viewBox: "0 0 40 300", preserveAspectRatio: "none", "aria-hidden": "true" }, s("path", { class: "umbul-kain", d: "M37 0C14 14 3 54 5 112 7 176 2 236 6 300H37Z" }), s("path", { class: "umbul-tiang", d: "M37 0V300" })),
      this.field, h("span", { class: "umbul-tujuan" }, "Flyover"), this.percent);
  }

  update(m: HudModel): void {
    const pct = Math.round(Math.min(1, Math.max(0, m.progress)) * 100);
    text(this.percent, `${pct}%`);
    attr(this.el, "aria-valuenow", String(pct));
    const seen = new Set<string>();
    for (const k of m.marks) {
      if (k.kind !== "saya" && k.kind !== "teman") continue;
      seen.add(k.id);
      let pin = this.pins.get(k.id);
      if (!pin) {
        const face = ponco(k.color);
        pin = { el: h("span", { class: `umbul-pin ${k.kind}` }, face), icon: face };
        this.pins.set(k.id, pin);
        this.field.append(pin.el);
      }
      tint(pin.icon, k.color);
      style(pin.el, "bottom", `${(Math.min(1, Math.max(0, k.s / FINISH_S)) * 100).toFixed(1)}%`);
    }
    for (const [id, pin] of this.pins) {
      if (seen.has(id)) continue;
      pin.el.remove();
      this.pins.delete(id);
    }
  }

  clear(): void {
    for (const pin of this.pins.values()) pin.el.remove();
    this.pins.clear();
  }
}

export class Hud {
  readonly el: HTMLElement;
  readonly tags = h("div", { class: "label-lapis", "aria-hidden": "true" });
  area: FreeArea = { from: 0, to: Infinity, left: [0, Infinity], right: [0, Infinity] };
  private lastDraw = -Infinity;
  private readonly tagRows = new Map<string, TagRow>();
  private readonly mates = new Map<string, MateRow>();

  private readonly sectorId = h("b", { class: "babak-nomor" });
  private readonly sector = h("strong", {});
  private readonly cargo = h("span", {});
  private readonly money = h("span", {});
  private readonly carry = h("p", { class: "bilah bawaan", hidden: true });
  private readonly rise = h("span", {});
  private readonly time = h("strong", { class: "jam" });
  readonly banner = new RouteBanner();
  private readonly gauge = new WaterGauge();

  private readonly teamList = h("ul", {});
  private readonly mic = h("p", { class: "mik bilah" });

  private readonly alert = h("p", { class: "siaga bilah", hidden: true });
  private readonly alertVoice = h("p", { class: "hanya-pembaca", role: "alert" });
  private readonly link = h("p", { class: "sambung bilah", role: "status", hidden: true });

  private readonly prompt: HTMLElement;
  private readonly tapRow: HTMLElement;
  private readonly tapText = h("span", { class: "bilah aksi-teks" });
  private readonly holdRow: HTMLElement;
  private readonly holdKey = h("kbd", { class: "bilah" });
  private readonly hold = new Sunk("aksi-tahan");
  private readonly tools: { el: HTMLElement; name: HTMLElement; left: HTMLElement }[];
  /** Panel yang menempel di tepi layar, dihindari oleh label nama. */
  readonly panels: readonly HTMLElement[];
  readonly team: HTMLElement;

  constructor(openMap: () => void, openMenu: () => void, private readonly pressOnce: () => boolean) {
    const start = h("header", { class: "hud-awal" }, h("p", { class: "bilah babak-kini" }, this.sectorId, this.sector), h("p", { class: "bilah titipan" }, this.cargo, this.money), this.carry);
    const end = h("div", { class: "hud-akhir bilah" }, this.time, this.rise, button("Peta", openMap, "gelap", { "aria-keyshortcuts": "M" }), button("Menu", openMenu, "gelap", { "aria-keyshortcuts": "Escape" }));
    const team = h("section", { class: "regu", "aria-label": "Regu" }, this.teamList, this.mic);

    this.tools = [1, 2].map((n) => {
      const name = h("span", {});
      const left = h("b", {});
      return { el: h("li", { class: "bilah" }, h("kbd", {}, String(n)), name, left), name, left };
    });
    this.tapRow = h("p", {}, h("kbd", { class: "bilah" }, "E"), this.tapText);
    this.holdRow = h("p", {}, this.holdKey, this.hold.el);
    this.prompt = h("section", { class: "hud-aksi", "aria-label": "Aksi" }, this.tapRow, this.holdRow, h("ul", { class: "hud-alat" }, ...this.tools.map((t) => t.el)));

    this.team = team;
    this.panels = [start, end, team, this.gauge.el, this.alert, this.link];
    this.el = h("div", { class: "hud", hidden: true }, start, end, this.banner.el, h("div", { class: "hud-tengah" }, this.link, this.alert), team, this.prompt, this.gauge.el, this.alertVoice);
  }

  /** `playing` = false di lobi: hanya label nama, aksi, dan sambungan yang tampil. */
  draw(m: HudModel, now: number, playing: boolean): boolean {
    this.drawTags(m.tags);
    if (now - this.lastDraw < REFRESH_MS) return false;
    this.lastDraw = now;
    cls(this.el, "hanya-aksi", !playing);
    this.drawPrompt(m);
    this.drawAlert(m);
    if (!playing) return true;
    this.drawTop(m);
    this.drawTeam(m);
    this.banner.update(m);
    const me = m.team.find((t) => t.me);
    this.gauge.update(m.depth, m.vehicle, { color: me?.color ?? "#f2c230", helmet: me?.helmet ?? false });
    return true;
  }

  private drawTop(m: HudModel): void {
    const mine = m.marks.find((k) => k.kind === "saya");
    text(this.sectorId, String((mine ? sectorAt(mine.s) : SECTORS.find((q) => q.name === m.sectorName) ?? SECTORS[0]).id));
    text(this.sector, m.sectorName);
    // riseRate() di shared/map.ts memakai meter per menit, SECTORS memakai sentimeter. Keduanya diterima.
    const cm = Math.abs(m.risePerMin) < 0.5 ? m.risePerMin * 100 : m.risePerMin;
    text(this.rise, `Air +${cm.toFixed(1).replace(".0", "").replace(".", ",")} cm/mnt`);
    text(this.cargo, `Titipan ${m.delivered}/${m.items}`);
    text(this.money, rupiah(m.money));
    text(this.time, clock(m.elapsedMs));
    text(this.carry, m.carrying ? `Membawa ${m.carrying}` : "");
    show(this.carry, m.carrying !== "");
  }

  private drawTeam(m: HudModel): void {
    const seen = new Set<string>();
    for (const t of m.team) {
      seen.add(t.id);
      this.drawMate(t);
    }
    for (const [id, row] of this.mates) {
      if (seen.has(id)) continue;
      row.el.remove();
      this.mates.delete(id);
    }
    text(this.mic, MIC_WORD[m.mic]);
    show(this.mic, m.mic !== "tidak-ada");
    cls(this.mic, "aktif", m.mic === "bicara");
  }

  private drawMate(t: HudTeam): void {
    let row = this.mates.get(t.id);
    if (!row) {
      const face = faceImage();
      const name = h("b", {});
      const doing = h("span", {});
      const talk = icon("bicara");
      row = { el: h("li", {}, h("span", { class: "wajah" }, face), talk, h("p", { class: "bilah regu-teks" }, name, doing)), face, name, doing, talk };
      this.mates.set(t.id, row);
      this.teamList.append(row.el);
    }
    setFace(row.face, t.color, t.helmet, t.mood);
    style(row.el, "--warna", t.color);
    text(row.name, t.me ? `${t.name} (kamu)` : t.name);
    const ping = t.lost || (t.me && t.ping === 0) ? "" : `${Math.round(t.ping)} ms`;
    text(row.doing, [t.doing, t.muted ? "bisu" : t.speaking ? "bicara" : "", ping].filter(Boolean).join(", "));
    cls(row.el, "putus", t.lost);
    cls(row.el, "gawat", t.lost || t.mood === "panik");
    show(row.talk, t.speaking && !t.muted);
  }

  private drawPrompt(m: HudModel): void {
    show(this.tapRow, m.tap !== "");
    text(this.tapText, m.tap);
    const running = m.effort >= 0;
    show(this.holdRow, m.hold !== "" || running);
    text(this.holdKey, this.pressOnce() ? "E sekali" : "Tahan E");
    this.hold.text(m.hold);
    this.hold.level(running ? m.effort : 0);
    cls(this.holdRow, "berjalan", running);
    this.tools.forEach((slot, i) => {
      const tool = m.tools[i];
      show(slot.el, tool !== undefined);
      if (!tool) return;
      text(slot.name, TOOLS[tool.id].label);
      text(slot.left, tool.left === null ? "" : `sisa ${tool.left}`);
      cls(slot.el, "dipegang", tool.active);
      attr(slot.el, "aria-current", tool.active ? "true" : null);
    });
  }

  private drawAlert(m: HudModel): void {
    show(this.alert, m.alert !== "");
    text(this.alert, m.alert);
    // Hitungan detik di dalam peringatan tidak dibacakan ulang setiap detik.
    const core = m.alert.replace(/\d+/g, "");
    if ((this.alertVoice.dataset.inti ?? "") !== core) {
      this.alertVoice.dataset.inti = core;
      this.alertVoice.textContent = m.alert;
    }
    show(this.link, m.link === "menyambung");
    text(this.link, m.link === "menyambung" ? "Menyambung ulang. Karaktermu ditahan sebentar." : "");
  }

  // ---------- Label nama ----------

  private drawTags(tags: readonly HudTag[]): void {
    const seen = new Set<string>();
    for (const t of tags) {
      seen.add(t.id);
      let row = this.tagRows.get(t.id);
      if (!row) {
        const say = h("p", { class: "label-kata bilah", hidden: true });
        const name = h("b", {});
        const extra = h("span", {});
        const arrow = icon("panah", "ikon panah");
        const mark = h("span", { class: "label-ikon" });
        row = { el: h("div", { class: "label" }, say, h("p", { class: "label-baris bilah" }, arrow, mark, name, extra)), say, name, extra, arrow, mark, markName: "" };
        this.tagRows.set(t.id, row);
        this.tags.append(row.el);
      }
      const edge = t.edge;
      const ax = edge === null ? -50 : -50 - 50 * Math.cos(edge);
      const ay = edge === null ? -100 : -50 - 50 * Math.sin(edge);
      let { x, y } = t;
      if (edge !== null) {
        const [top, bottom] = Math.cos(edge) < 0 ? this.area.left : this.area.right;
        x = Math.min(Math.max(x, this.area.from), this.area.to);
        y = Math.min(Math.max(y, top + TAG_HALF), Math.max(top, bottom) - TAG_HALF);
      }
      style(row.el, "transform", `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(${ax.toFixed(0)}%, ${ay.toFixed(0)}%)`);
      style(row.el, "--warna", t.color);
      text(row.name, t.name);
      if (row.markName !== t.mark) {
        row.markName = t.mark;
        row.mark.replaceChildren(...(t.mark ? [icon(t.mark)] : []));
      }
      const word = t.mark && t.mark !== "bicara" ? MARK_WORD[t.mark] : "";
      text(row.extra, [word, edge === null ? "" : `${Math.round(t.distance)} m`].filter(Boolean).join(", "));
      cls(row.el, "genting", word !== "");
      show(row.arrow, edge !== null);
      cls(row.arrow.parentElement!, "balik", edge !== null && Math.cos(edge) > 0.3);
      if (edge !== null) style(row.arrow, "transform", `rotate(${edge.toFixed(2)}rad)`);
      show(row.say, t.say !== "" && edge === null);
      text(row.say, t.say);
    }
    for (const [id, row] of this.tagRows) {
      if (seen.has(id)) continue;
      row.el.remove();
      this.tagRows.delete(id);
    }
  }

  clear(): void {
    this.tags.replaceChildren();
    this.tagRows.clear();
    this.teamList.replaceChildren();
    this.mates.clear();
    this.banner.clear();
    this.lastDraw = -Infinity;
  }
}
