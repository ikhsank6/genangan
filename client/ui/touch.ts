import type { AppActions, HudModel } from "../contracts.ts";
import { attr, cls, h, show, style, text } from "./dom.ts";
import { icon } from "./icons.ts";

/** Geseran sekecil ini dianggap lurus. */
const DIAM = 0.1;
/** Di atas 1 = halus di tengah, penuh di ujung. */
const LENGKUNG = 1.35;

/** Kontrol layar sentuh. Joystick di kiri untuk belok, satu tombol di kanan untuk semuanya. Gas menyala sendiri. */
export class Touch {
  readonly el: HTMLElement;
  /** Dua kelompok tombol, dihindari oleh label nama. */
  readonly groups: readonly HTMLElement[];
  private micOn = false;
  private readonly letGo: (() => void)[] = [];
  private readonly word = h("b", {});
  private readonly whom = h("span", {});
  private readonly brakeIcon = icon("rem");
  private readonly startIcon = icon("nyala");
  private readonly act = h("button", { type: "button", class: "aksi" }, this.brakeIcon, this.startIcon, this.word, this.whom);
  private readonly crew: HTMLElement;
  private readonly mic: HTMLButtonElement;

  constructor(actions: AppActions, private readonly openMic: () => boolean, openWheel: () => void) {
    const stick = this.joystick((v) => actions.touch.steer(v));
    this.hold(this.act, () => actions.touch.act(true), () => actions.touch.act(false));

    this.mic = h("button", { type: "button", class: "sentuh-tombol" }, icon("bicara"), h("span", {}, "Bicara"));
    this.mic.addEventListener("click", () => {
      if (!this.openMic()) return;
      this.micOn = !this.micOn;
      actions.talk(this.micOn);
    });
    this.hold(this.mic, () => { if (!this.openMic()) actions.talk(true); }, () => { if (!this.openMic()) actions.talk(false); });
    this.crew = h("div", { class: "sentuh-baris", hidden: true }, h("button", { type: "button", class: "sentuh-tombol", onclick: openWheel }, "Perintah"), this.mic);

    this.groups = [h("div", { class: "sentuh-kiri" }, this.crew, stick), h("div", { class: "sentuh-kanan" }, this.act)];
    this.el = h("div", { class: "sentuh", hidden: true }, ...this.groups);
    this.el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  update(m: HudModel): void {
    const { prompt } = m;
    text(this.word, prompt === null ? (m.wave ? "Rem!" : "Rem") : prompt.kind === "bantu" ? "Bantu" : "Hidupkan");
    text(this.whom, prompt === null ? (m.wave ? "ada ombak" : "") : prompt.kind === "bantu" ? prompt.name : "ketuk terus");
    cls(this.act, "ajak", prompt !== null || m.wave);
    show(this.brakeIcon, prompt === null);
    show(this.startIcon, prompt !== null);
    // Sendirian tidak perlu perintah dan mikrofon.
    show(this.crew, m.team.length > 1);
    show(this.mic, m.mic !== "tidak-ada");
    cls(this.mic, "ditekan", m.mic === "bicara");
    attr(this.mic, "aria-label", this.openMic() ? "Nyalakan atau matikan mikrofon" : "Tahan untuk bicara");
  }

  /** Dipanggil saat menu terbuka atau layar berganti: semua tombol dilepas. */
  release(): void {
    for (const off of this.letGo) off();
  }

  /** Satu jempol menahan `el`, juga kalau ia bergeser keluar dari gambarnya. */
  private grip(el: HTMLElement, down: (e: PointerEvent) => void, move: (e: PointerEvent) => void, end: () => void): void {
    let id = -1;
    const off = (): void => {
      if (id < 0) return;
      id = -1;
      cls(el, "ditekan", false);
      end();
    };
    el.addEventListener("pointerdown", (e) => {
      if (id >= 0) return;
      id = e.pointerId;
      el.setPointerCapture(id);
      cls(el, "ditekan", true);
      down(e);
    });
    el.addEventListener("pointermove", (e) => { if (e.pointerId === id) move(e); });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) el.addEventListener(type, (e) => { if (e.pointerId === id) off(); });
    this.letGo.push(off);
  }
  private hold(el: HTMLElement, start: () => void, end: () => void): void {
    this.grip(el, start, () => {}, end);
  }

  /** Setir geser. Yang dihitung letak jempol dari tengah lingkarannya, jadi mengetuk salah satu sisinya juga berbelok. */
  private joystick(steer: (v: number) => void): HTMLElement {
    const knob = h("i", { class: "setir-kenop" });
    const base = h("div", { class: "setir-alas" }, icon("panah", "ikon balik"), icon("panah"), knob);
    const el = h("div", { class: "setir", role: "group", "aria-label": "Setir, geser ke kiri atau kanan" }, base);
    const aim = (e: PointerEvent): void => {
      const r = base.getBoundingClientRect();
      const reach = (r.width - knob.offsetWidth) / 2 - 7;
      const v = Math.max(-1, Math.min(1, (e.clientX - r.left - r.width / 2) / reach));
      style(knob, "transform", `translateX(${(v * reach).toFixed(1)}px)`);
      const strong = Math.max(0, Math.abs(v) - DIAM) / (1 - DIAM);
      steer(Math.sign(v) * strong ** LENGKUNG);
      cls(el, "ke-kiri", v < -DIAM);
      cls(el, "ke-kanan", v > DIAM);
    };
    this.grip(el, aim, aim, () => {
      style(knob, "transform", "none");
      cls(el, "ke-kiri", false);
      cls(el, "ke-kanan", false);
      steer(0);
    });
    return el;
  }
}
