import type { AppActions, HudModel } from "../contracts.ts";
import { attr, cls, h, show, text } from "./dom.ts";
import { icon } from "./icons.ts";

/** Kontrol layar sentuh. Jempol kiri belok, jempol kanan gas, rem, lompat, dan tombol E. */
export class Touch {
  readonly el: HTMLElement;
  /** Dua kelompok tombol, dihindari oleh label nama. */
  readonly groups: readonly HTMLElement[];
  private micOn = false;
  private readonly letGo: (() => void)[] = [];
  private readonly help = h("button", { type: "button", class: "sentuh-tombol bantu" });
  private readonly helpWord = h("span", {});
  private readonly helpName = h("span", {});
  private readonly crew: HTMLElement;
  private readonly mic: HTMLButtonElement;

  constructor(private readonly actions: AppActions, private readonly openMic: () => boolean, openWheel: () => void) {
    const { touch } = actions;
    const key = (label: string, className = ""): HTMLButtonElement => h("button", { type: "button", class: `sentuh-tombol ${className}`.trim() }, label);
    const left = h("button", { type: "button", class: "sentuh-tombol belok balik", "aria-label": "Belok kiri" }, icon("panah"));
    const right = h("button", { type: "button", class: "sentuh-tombol belok", "aria-label": "Belok kanan" }, icon("panah"));
    const steer = h("div", { class: "sentuh-belok" }, left, right);
    // Jempol boleh digeser dari kiri ke kanan tanpa diangkat.
    this.slide(steer, [[left, () => touch.steer(-1)], [right, () => touch.steer(1)]], () => touch.steer(0));

    const gas = key("Gas", "gas");
    const brake = key("Rem");
    const jump = key("Lompat");
    // Sambil menahan gas, jempol cukup digeser ke Lompat. Gasnya tidak lepas.
    this.slide(gas, [[gas, () => touch.gas(1)], [brake, () => touch.gas(-1)], [jump, () => touch.jump()]], () => touch.gas(0));
    this.slide(brake, [[brake, () => touch.gas(-1)], [gas, () => touch.gas(1)]], () => touch.gas(0));
    this.slide(jump, [[jump, () => touch.jump()]], () => undefined);
    this.help.append(this.helpWord, this.helpName);
    this.slide(this.help, [[this.help, () => touch.assist(true)]], () => touch.assist(false));

    this.mic = h("button", { type: "button", class: "sentuh-tombol" }, icon("bicara"), h("span", {}, "Bicara"));
    this.mic.addEventListener("click", () => {
      if (!this.openMic()) return;
      this.micOn = !this.micOn;
      actions.talk(this.micOn);
    });
    this.slide(this.mic, [[this.mic, () => { if (!this.openMic()) actions.talk(true); }]], () => { if (!this.openMic()) actions.talk(false); });
    this.crew = h("div", { class: "sentuh-baris", hidden: true }, h("button", { type: "button", class: "sentuh-tombol", onclick: openWheel }, "Perintah"), this.mic);

    this.groups = [h("div", { class: "sentuh-kiri" }, this.crew, steer), h("div", { class: "sentuh-kanan" }, this.help, jump, brake, gas)];
    this.el = h("div", { class: "sentuh", hidden: true }, ...this.groups);
    this.el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  update(m: HudModel): void {
    text(this.helpWord, m.prompt === null ? "Klakson" : m.prompt.kind === "bantu" ? "Bantu" : "Hidupkan");
    text(this.helpName, m.prompt === null ? "" : m.prompt.kind === "bantu" ? m.prompt.name : "mesin");
    cls(this.help, "ajak", m.prompt !== null);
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

  /** Menekan `from`, lalu bergeser di antara `spots`. Tiap tombol dijalankan sekali saat jempol masuk. */
  private slide(from: HTMLElement, spots: readonly (readonly [HTMLElement, () => void])[], end: () => void): void {
    let id = -1;
    let on: HTMLElement | null = null;
    const move = (e: PointerEvent): void => {
      if (e.pointerId !== id) return;
      const hit = spots.find(([el]) => {
        const r = el.getBoundingClientRect();
        return e.clientX >= r.left - 6 && e.clientX <= r.right + 6 && e.clientY >= r.top - 6 && e.clientY <= r.bottom + 6;
      });
      // Jempol yang keluar dari semua tombol tetap menahan tombol terakhirnya.
      if (!hit || hit[0] === on) return;
      if (on) cls(on, "ditekan", false);
      on = hit[0];
      cls(on, "ditekan", true);
      hit[1]();
    };
    const off = (): void => {
      if (id < 0) return;
      id = -1;
      if (on) cls(on, "ditekan", false);
      on = null;
      end();
    };
    from.addEventListener("pointerdown", (e) => {
      if (id >= 0) return;
      id = e.pointerId;
      from.setPointerCapture(id);
      move(e);
    });
    from.addEventListener("pointermove", move);
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) from.addEventListener(type, (e) => { if (e.pointerId === id) off(); });
    this.letGo.push(off);
  }
}
