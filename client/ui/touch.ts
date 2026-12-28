import type { AppActions, HudModel } from "../contracts.ts";
import { attr, cls, h, show, text } from "./dom.ts";
import { icon } from "./icons.ts";

/** Kontrol layar sentuh. Jempol kiri belok, jempol kanan satu tombol untuk semuanya. Gas menyala sendiri. */
export class Touch {
  readonly el: HTMLElement;
  /** Dua kelompok tombol, dihindari oleh label nama. */
  readonly groups: readonly HTMLElement[];
  private micOn = false;
  private readonly letGo: (() => void)[] = [];
  private readonly word = h("b", {});
  private readonly whom = h("span", {});
  private readonly act = h("button", { type: "button", class: "sentuh-tombol aksi" }, this.word, this.whom);
  private readonly crew: HTMLElement;
  private readonly mic: HTMLButtonElement;

  constructor(private readonly actions: AppActions, private readonly openMic: () => boolean, openWheel: () => void) {
    const steer = (label: string, className: string): HTMLButtonElement => h("button", { type: "button", class: `sentuh-tombol belok ${className}`, "aria-label": label }, icon("panah"));
    const left = steer("Belok kiri", "balik");
    const right = steer("Belok kanan", "");
    const pair = h("div", { class: "sentuh-belok" }, left, right);
    // Jempol boleh digeser dari kiri ke kanan tanpa diangkat.
    this.hold(pair, [[left, () => actions.touch.steer(-1)], [right, () => actions.touch.steer(1)]], () => actions.touch.steer(0));
    this.hold(this.act, [[this.act, () => actions.touch.act(true)]], () => actions.touch.act(false));

    this.mic = h("button", { type: "button", class: "sentuh-tombol" }, icon("bicara"), h("span", {}, "Bicara"));
    this.mic.addEventListener("click", () => {
      if (!this.openMic()) return;
      this.micOn = !this.micOn;
      actions.talk(this.micOn);
    });
    this.hold(this.mic, [[this.mic, () => { if (!this.openMic()) actions.talk(true); }]], () => { if (!this.openMic()) actions.talk(false); });
    this.crew = h("div", { class: "sentuh-baris", hidden: true }, h("button", { type: "button", class: "sentuh-tombol", onclick: openWheel }, "Perintah"), this.mic);

    this.groups = [h("div", { class: "sentuh-kiri" }, this.crew, pair), h("div", { class: "sentuh-kanan" }, this.act)];
    this.el = h("div", { class: "sentuh", hidden: true }, ...this.groups);
    this.el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  update(m: HudModel): void {
    const { prompt } = m;
    text(this.word, prompt === null ? "Lompat" : prompt.kind === "bantu" ? "Bantu" : "Hidupkan");
    text(this.whom, prompt === null ? "" : prompt.kind === "bantu" ? prompt.name : "ketuk terus");
    cls(this.act, "ajak", prompt !== null);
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
  private hold(from: HTMLElement, spots: readonly (readonly [HTMLElement, () => void])[], end: () => void): void {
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
