import { ENGINE, TOOLS } from "../../shared/config.ts";
import type { AppActions, HudModel } from "../contracts.ts";
import { attr, cls, h, keepKeys, s, show, style, text } from "./dom.ts";
import { icon } from "./icons.ts";

const RING = 2 * Math.PI * 46;

/** Kontrol layar sentuh. Joystick di kiri, tuas gas dan tombol di kanan, sisanya untuk melihat sekitar. */
export class Touch {
  readonly el: HTMLElement;
  readonly look: HTMLElement;
  private gasValue = 0;
  private stickId = -1;
  private slot: 0 | 1 = 0;
  private micOn = false;
  private pressing = false;
  private readonly knob = h("span", { class: "stik-tombol" });
  private readonly stick = h("div", { class: "stik", role: "application", "aria-label": "Joystick jalan dan setir" }, this.knob);
  private readonly gasFill = h("span", { class: "tuas-isi" });
  private readonly gasText = h("b", {}, "0");
  private readonly gas = h("div", { class: "tuas", role: "slider", tabindex: "0", "aria-label": "Gas", "aria-orientation": "vertical", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": 0, hidden: true },
    this.gasFill, h("i", { style: `bottom:${ENGINE.gasHeld * 100}%`, "data-nilai": Math.round(ENGINE.gasHeld * 100) }), this.gasText, h("span", { class: "tuas-nama" }, "Gas"));
  private readonly act: HTMLButtonElement;
  private readonly actTap = h("b", {});
  private readonly actHold = h("span", {});
  private readonly ring = s("circle", { class: "cincin-isi", cx: 50, cy: 50, r: 46, "stroke-dasharray": RING, "stroke-dashoffset": RING });
  private readonly tool: HTMLButtonElement;
  private readonly swap: HTMLButtonElement;
  private readonly starter: HTMLButtonElement;
  private readonly horn: HTMLButtonElement;
  private readonly mic: HTMLButtonElement;

  constructor(private readonly actions: AppActions, private readonly openMic: () => boolean, openWheel: () => void, openChat: () => void) {
    const key = (label: string, run: () => void, className = ""): HTMLButtonElement => h("button", { type: "button", class: `sentuh-tombol ${className}`.trim(), onclick: run }, label);
    this.look = h("div", { class: "sentuh-lihat", "aria-hidden": "true" });
    this.lookPad();
    this.joystick();
    this.gasLever();

    this.act = h("button", { type: "button", class: "sentuh-aksi" }, s("svg", { class: "cincin", viewBox: "0 0 100 100", "aria-hidden": "true" }, s("circle", { cx: 50, cy: 50, r: 46 }), this.ring), this.actTap, this.actHold);
    this.holdable(this.act, (on) => { this.pressing = on; actions.context(on); });
    this.tool = key("Alat", () => actions.useTool());
    this.swap = key("Ganti alat", () => actions.switchTool(this.slot === 0 ? 1 : 0));
    this.starter = key("Starter", () => actions.startEngine(), "sentuh-starter");
    this.horn = key("Klakson", () => actions.horn());
    this.mic = h("button", { type: "button", class: "sentuh-tombol" }, icon("bicara"), h("span", {}, "Mik"));
    this.mic.addEventListener("click", () => {
      if (!this.openMic()) return;
      this.micOn = !this.micOn;
      actions.talk(this.micOn);
    });
    this.holdable(this.mic, (on) => { if (!this.openMic()) actions.talk(on); });

    this.el = h("div", { class: "sentuh", hidden: true },
      h("div", { class: "sentuh-kiri" }, h("div", { class: "sentuh-baris" }, key("Obrolan", openChat), this.mic), this.stick),
      h("div", { class: "sentuh-kanan" },
        h("div", { class: "sentuh-kisi" }, this.starter, key("Perintah", openWheel), this.horn, this.tool, this.swap, this.act), this.gas));
    keepKeys(this.gas);
    this.el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  update(m: HudModel): void {
    const v = m.vehicle;
    const drives = v !== null && v.driver && v.engine !== "tanpa";
    if (this.gas.hidden === drives) {
      show(this.gas, drives);
      this.setGas(0);
    }
    show(this.starter, drives && (v.engine === "mogok" || v.engine === "mati"));
    show(this.horn, drives);
    const active = m.tools.findIndex((t) => t.active);
    this.slot = active === 1 ? 1 : 0;
    const tool = m.tools[this.slot];
    show(this.tool, tool !== undefined);
    show(this.swap, m.tools.length > 1);
    if (tool) text(this.tool, tool.left === null ? TOOLS[tool.id].label : `${TOOLS[tool.id].label} ${tool.left}`);

    const idle = m.tap === "" && m.hold === "" && m.effort < 0 && !this.pressing;
    show(this.act, !idle);
    text(this.actTap, m.tap || m.hold);
    text(this.actHold, m.tap && m.hold ? `Tahan: ${m.hold}` : m.hold ? "tahan" : "");
    style(this.ring, "stroke-dashoffset", (RING * (1 - Math.min(1, Math.max(0, m.effort)))).toFixed(1));
    cls(this.mic, "aktif", m.mic === "bicara");
    attr(this.mic, "aria-label", this.openMic() ? "Nyalakan atau matikan mikrofon" : "Tahan untuk bicara");
    show(this.mic, m.mic !== "tidak-ada");
  }

  /** Dipanggil saat menu terbuka atau layar berganti: semua masukan dilepas. */
  release(resetGas: boolean): void {
    this.stickId = -1;
    style(this.knob, "transform", "translate(0px, 0px)");
    this.actions.touch.move(0, 0);
    if (this.pressing) {
      this.pressing = false;
      this.actions.context(false);
    }
    if (resetGas) this.setGas(0);
  }

  private holdable(el: HTMLElement, set: (on: boolean) => void): void {
    let down = false;
    const off = (): void => {
      if (!down) return;
      down = false;
      cls(el, "ditekan", false);
      set(false);
    };
    el.addEventListener("pointerdown", (e) => {
      if (down) return;
      down = true;
      el.setPointerCapture(e.pointerId);
      cls(el, "ditekan", true);
      set(true);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(type, off);
  }

  private lookPad(): void {
    const last = new Map<number, [number, number]>();
    this.look.addEventListener("pointerdown", (e) => {
      this.look.setPointerCapture(e.pointerId);
      last.set(e.pointerId, [e.clientX, e.clientY]);
    });
    this.look.addEventListener("pointermove", (e) => {
      const p = last.get(e.pointerId);
      if (!p) return;
      this.actions.touch.look(e.clientX - p[0], e.clientY - p[1]);
      last.set(e.pointerId, [e.clientX, e.clientY]);
    });
    for (const type of ["pointerup", "pointercancel"] as const) this.look.addEventListener(type, (e) => last.delete(e.pointerId));
  }

  private joystick(): void {
    const move = (e: PointerEvent): void => {
      if (e.pointerId !== this.stickId) return;
      const r = this.stick.getBoundingClientRect();
      const reach = r.width / 2 - 14;
      let x = (e.clientX - r.left - r.width / 2) / reach;
      let y = (e.clientY - r.top - r.height / 2) / reach;
      const len = Math.hypot(x, y);
      if (len > 1) {
        x /= len;
        y /= len;
      }
      style(this.knob, "transform", `translate(${(x * reach).toFixed(0)}px, ${(y * reach).toFixed(0)}px)`);
      // Zona mati kecil supaya jempol yang diam tidak membuat karakter merayap.
      if (len < 0.12) this.actions.touch.move(0, 0);
      else this.actions.touch.move(x, -y);
    };
    this.stick.addEventListener("pointerdown", (e) => {
      this.stickId = e.pointerId;
      this.stick.setPointerCapture(e.pointerId);
      move(e);
    });
    this.stick.addEventListener("pointermove", move);
    for (const type of ["pointerup", "pointercancel"] as const) this.stick.addEventListener(type, (e) => {
      if (e.pointerId === this.stickId) this.release(false);
    });
  }

  private gasLever(): void {
    let id = -1;
    const move = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      const r = this.gas.getBoundingClientRect();
      const v = 1 - (e.clientY - r.top - 10) / (r.height - 20);
      this.setGas(v < 0.06 ? 0 : v);
    };
    this.gas.addEventListener("pointerdown", (e) => {
      id = e.pointerId;
      this.gas.setPointerCapture(id);
      move(e);
    });
    this.gas.addEventListener("pointermove", move);
    for (const type of ["pointerup", "pointercancel"] as const) this.gas.addEventListener(type, () => { id = -1; });
    this.gas.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowUp" ? 0.05 : e.key === "ArrowDown" ? -0.05 : 0;
      if (step) this.setGas(this.gasValue + step);
    });
  }

  private setGas(v: number): void {
    this.gasValue = Math.min(1, Math.max(0, v));
    const pct = Math.round(this.gasValue * 100);
    style(this.gasFill, "transform", `scaleY(${this.gasValue.toFixed(3)})`);
    text(this.gasText, String(pct));
    attr(this.gas, "aria-valuenow", String(pct));
    this.actions.touch.gas(this.gasValue);
  }
}
