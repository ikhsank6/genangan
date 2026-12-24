import { ENGINE, WALK, type VehicleType } from "../../shared/config.ts";
import type { HudVehicle } from "../contracts.ts";
import { attr, cls, h, metres, show, style, text } from "./dom.ts";
import { bodyView, sideView } from "./portraits.ts";

/** Sama dengan BOAT_DRAFT dan SWIM_DRAFT di game.ts: seberapa dalam benda mengapung terbenam. */
const BOAT_DRAFT = 0.2;
const SWIM_DRAFT = 1.25;
/** Tinggi tanah dari tepi bawah tangki, piksel. */
const GROUND = 12;
const ENGINE_WORD: Record<HudVehicle["engine"], string> = { tanpa: "", hidup: "menyala", batuk: "batuk", mogok: "mogok", mati: "mati total" };
const GAS_MARK = Math.round(ENGINE.gasHeld * 100);

function bar(label: string, mark: number, className = ""): { el: HTMLElement; fill: HTMLElement; value: HTMLElement } {
  const fill = h("span", { class: "batang-isi" });
  const value = h("b", {});
  return { el: h("p", { class: `ukur ${className}` }, h("span", {}, label), h("span", { class: "batang" }, fill, h("i", { style: `left:${mark}%` })), value), fill, value };
}

/** Pengukur air: benda dari samping dengan garis air pada tinggi yang benar menurut meter. */
export class WaterGauge {
  readonly el: HTMLElement;
  private readonly tank: HTMLElement;
  private readonly dry = h("img", { class: "benda muka-atas", alt: "" });
  private readonly wet = h("img", { class: "benda benda-basah muka-bawah", alt: "" });
  private readonly name = h("strong", {});
  private readonly state = h("span", {});
  private readonly depth = h("strong", {});
  private readonly note = h("p", { class: "air-catatan" });
  private readonly pipe: HTMLElement;
  private readonly pipeText = h("span", {});
  private readonly speed = h("strong", { class: "laju" });
  private readonly gas = bar("Gas", GAS_MARK, "gas");
  private readonly wetness = bar("Basah", ENGINE.coughAt);
  private readonly tilt: HTMLElement;
  private readonly tiltDot = h("span", { class: "miring-tanda" });
  private readonly tiltWord = h("b", {});
  private readonly strip: HTMLElement;
  private subject = "";
  private size = { w: 1, h: 1 };
  /** Piksel per meter. */
  private scale = 0;
  private box = { w: 0, h: 0 };

  constructor() {
    this.pipe = h("p", { class: "knalpot" }, this.pipeText);
    this.tank = h("div", { class: "tangki" }, h("div", { class: "tangki-bidang" }), this.dry, this.wet, h("div", { class: "tangki-air" }, h("div", { class: "muka-bawah" })), h("div", { class: "tangki-garis" }, h("div", { class: "muka-garis" })), this.pipe, this.note);
    this.tilt = h("p", { class: "ukur miring" }, h("span", {}, "Miring"), h("span", { class: "miring-jalur" }, h("i", {}), this.tiltDot), this.tiltWord);
    this.strip = h("div", { class: "laju-baris" }, this.speed, this.gas.el, this.wetness.el, this.tilt);
    this.el = h("section", { class: "ukur-air", "aria-label": "Kedalaman air dan kendaraan" }, h("div", { class: "ukur-kepala" }, h("p", { class: "bilah dalam" }, this.depth), h("p", { class: "bilah benda-nama" }, this.name, this.state)), this.tank, this.strip);
    new ResizeObserver(() => {
      this.box = { w: this.tank.clientWidth, h: this.tank.clientHeight };
      this.fit();
    }).observe(this.tank);
  }

  update(depth: number, v: HudVehicle | null, me: { color: string; helmet: boolean }): void {
    this.pickSubject(v?.type ?? "", v?.style ?? 0, me);
    this.place(depth, v);
    this.words(depth, v);
  }

  private pickSubject(type: VehicleType | "", vehicleStyle: number, me: { color: string; helmet: boolean }): void {
    const key = type ? `${type}:${vehicleStyle}` : `badan:${me.color}:${me.helmet}`;
    if (key === this.subject) return;
    this.subject = key;
    const ready = (s: { url: string; w: number; h: number }): void => {
      if (this.subject !== key) return;
      this.dry.src = this.wet.src = s.url;
      this.size = s;
      this.fit();
    };
    if (type) sideView(type, vehicleStyle, ready);
    else bodyView(me.color, me.helmet, ready);
  }

  /** Skala dipilih supaya benda muat utuh. Lebar 62% disisakan untuk benda, sisanya angka. */
  private fit(): void {
    const { w, h: tall } = this.box;
    if (!w) return;
    this.scale = Math.min((tall - GROUND - 2) / this.size.h, (w * 0.64) / this.size.w);
    for (const img of [this.dry, this.wet]) {
      style(img, "width", `${(this.size.w * this.scale).toFixed(1)}px`);
      style(img, "height", `${(this.size.h * this.scale).toFixed(1)}px`);
    }
    style(this.tank, "--benda", `${(this.size.w * this.scale).toFixed(1)}px`);
  }

  private place(depth: number, v: HudVehicle | null): void {
    if (!this.scale) return;
    const draft = v ? (v.type === "perahu" ? BOAT_DRAFT : Infinity) : SWIM_DRAFT;
    const float = Math.max(0, depth - draft) * this.scale;
    const line = this.box.h - GROUND - Math.max(0, depth) * this.scale;
    // Di darat garisnya turun ke bawah tanah, bukan menggantung di nol.
    const top = depth <= 0.005 ? this.box.h + 8 : Math.max(6, line);
    style(this.tank, "--muka", `${top.toFixed(1)}px`);
    // Gambar memakai koordinatnya sendiri, jadi garis airnya digeser ke tepi atas gambar.
    const imgTop = this.box.h - GROUND - float - this.size.h * this.scale;
    for (const img of [this.dry, this.wet]) {
      style(img, "--muka", `${(top - imgTop).toFixed(1)}px`);
      style(img, "translate", `0 ${(-float).toFixed(1)}px`);
    }
    const exhaust = v?.exhaust ?? null;
    show(this.pipe, exhaust !== null);
    if (exhaust !== null) style(this.pipe, "bottom", `${(GROUND + exhaust * this.scale).toFixed(1)}px`);
  }

  private words(depth: number, v: HudVehicle | null): void {
    text(this.depth, metres(Math.max(0, depth)));
    const exhaust = v?.exhaust ?? null;
    const gap = exhaust === null ? 0 : Math.round((exhaust - depth) * 100);
    const under = exhaust !== null && gap <= 0;
    if (exhaust !== null) text(this.pipeText, under ? `Knalpot terendam ${-gap} cm` : `Knalpot ${metres(exhaust)}`);
    cls(this.pipe, "perlu", under);

    const deep = !v && depth >= WALK.pushBelow;
    show(this.note, exhaust === null);
    text(this.note, v ? "Tanpa mesin, tidak bisa mogok"
      : depth < 0.02 ? "Kering" : depth < WALK.runBelow ? "Masih bisa lari" : depth < WALK.wadeBelow ? "Jalan jadi pelan"
        : depth < WALK.pushBelow ? "Masih bisa mendorong" : depth < WALK.swimAbove ? "Terlalu dalam untuk mendorong" : "Kamu berenang");
    cls(this.note, "perlu", deep);

    text(this.name, v ? v.label : "Jalan kaki");
    show(this.strip, v !== null);
    const word = v ? ENGINE_WORD[v.engine] : "";
    text(this.state, v ? [word, v.damage > 0 ? `rusak ${Math.round(v.damage)}%` : "", v.driver ? "" : "kamu menumpang"].filter(Boolean).join(", ") : "");
    cls(this.state, "perlu", v !== null && (v.engine === "batuk" || v.engine === "mogok" || v.engine === "mati"));
    if (!v) return;

    text(this.speed, `${Math.round(Math.abs(v.speed))} km/jam`);
    const motor = v.engine !== "tanpa";
    show(this.gas.el, motor);
    show(this.wetness.el, motor);
    show(this.tilt, v.tilt !== null);
    if (motor) {
      const gas = Math.round(v.throttle * 100);
      const wet = Math.round(v.wet);
      style(this.gas.fill, "transform", `scaleX(${gas / 100})`);
      text(this.gas.value, `${gas}%`);
      cls(this.gas.el, "perlu", v.driver && under && v.throttle < ENGINE.gasHeld && (v.engine === "hidup" || v.engine === "batuk"));
      style(this.wetness.fill, "transform", `scaleX(${Math.min(1, wet / 100)})`);
      text(this.wetness.value, `${wet}%`);
      cls(this.wetness.el, "perlu", wet >= ENGINE.coughAt);
    }
    if (v.tilt !== null) {
      const t = Math.min(1, Math.max(-1, v.tilt));
      const to = t > 0 ? "kiri" : "kanan";
      style(this.tiltDot, "left", `${(50 - t * 46).toFixed(0)}%`);
      text(this.tiltWord, Math.abs(t) < 0.25 ? "seimbang" : Math.abs(t) < 0.65 ? `ke ${to}` : `ke ${to}, hampir terbalik`);
      cls(this.tilt, "perlu", Math.abs(t) >= 0.65);
    }
    attr(this.tank, "data-jenis", v.type);
  }
}
