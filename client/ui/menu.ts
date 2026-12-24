import type { AppActions, SettingsStore } from "../contracts.ts";
import type { Dialog, Dialogs } from "./dialog.ts";
import { button, h, keepKeys, ponco, text, type Child } from "./dom.ts";

const persen = (v: number): string => `${Math.round(v * 100)}%`;

function settingsForm(store: SettingsStore): HTMLElement {
  const now = store.get();
  const sync: (() => void)[] = [];

  const radios = <K extends "quality" | "voiceMode">(key: K, legend: string, note: string, options: readonly (readonly [string, string])[]): HTMLElement => {
    const inputs = options.map(([value]) => h("input", { type: "radio", name: `atur-${key}`, value, checked: now[key] === value, onchange: () => store.set({ [key]: value }) }));
    sync.push(() => inputs.forEach((i) => { i.checked = i.value === store.get()[key]; }));
    return h("fieldset", { class: "atur" }, h("legend", {}, legend),
      h("div", { class: "pilihan" }, ...options.map(([, label], i) => h("label", {}, inputs[i], h("span", {}, label)))),
      note && h("p", { class: "catatan" }, note));
  };
  const slider = (key: "volume" | "voiceVolume" | "look", label: string, min: number, max: number): HTMLElement => {
    const out = h("output", {}, persen(now[key]));
    const input = h("input", { type: "range", min, max, step: 0.05, value: now[key], oninput: () => store.set({ [key]: Number(input.value) }) });
    sync.push(() => {
      input.value = String(store.get()[key]);
      text(out, persen(store.get()[key]));
      input.setAttribute("aria-valuetext", out.textContent ?? "");
    });
    return h("label", { class: "atur atur-geser" }, h("span", {}, label), out, input);
  };
  const check = (key: "toggleHold" | "reducedShake", label: string, note: string): HTMLElement => {
    const input = h("input", { type: "checkbox", checked: now[key], onchange: () => store.set({ [key]: input.checked }) });
    sync.push(() => { input.checked = store.get()[key]; });
    return h("label", { class: "atur atur-centang" }, input, h("span", {}, label, h("small", {}, note)));
  };

  const el = h("div", { class: "pengaturan" },
    radios("quality", "Kualitas gambar", "Pilih rendah jika permainan tersendat.", [["rendah", "Rendah"], ["sedang", "Sedang"], ["tinggi", "Tinggi"]]),
    slider("volume", "Volume suara permainan", 0, 1),
    slider("voiceVolume", "Volume suara teman", 0, 1),
    radios("voiceMode", "Mikrofon", "Mikrofon baru diminta saat pertama kali dipakai.", [["tekan", "Tahan untuk bicara"], ["terbuka", "Terus menyala"]]),
    slider("look", "Kecepatan pandangan", 0.3, 2),
    check("toggleHold", "Tekan sekali untuk aksi tahan", "Tekan E sekali untuk mulai mendorong, sekali lagi untuk berhenti."),
    check("reducedShake", "Kurangi guncangan kamera", "Kamera tetap tenang saat menabrak atau terperosok."));
  store.subscribe(() => sync.forEach((f) => f()));
  return el;
}

const KEYS: readonly (readonly [string, string, string])[] = [
  ["Jalan dan setir", "W A S D", "Joystick kiri"],
  ["Gas", "W, tahan Shift untuk gas halus", "Tuas kanan, nilainya tertahan"],
  ["Melihat sekitar", "Gerakkan mouse", "Geser layar"],
  ["Naik, turun, ambil", "E", "Tombol aksi"],
  ["Dorong, angkat, keringkan", "Tahan E", "Tahan tombol aksi"],
  ["Pakai alat", "Klik kiri", "Tombol alat"],
  ["Ganti alat", "1 dan 2", "Tombol ganti alat"],
  ["Starter mesin", "R", "Tombol starter"],
  ["Roda perintah", "Tahan Q, lalu 1 sampai 8", "Tombol perintah"],
  ["Klakson", "H", "Tombol klakson"],
  ["Obrolan", "Enter", "Tombol obrolan"],
  ["Bicara", "Tahan V", "Tahan tombol mik"],
  ["Peta", "M", "Tombol peta"],
  ["Menu", "Esc", "Tombol menu"]
];

export interface VoiceRow { id: string; name: string; color: string; muted: boolean }
export interface MenuDeps {
  actions: AppActions;
  settings: SettingsStore;
  dialogs: Dialogs;
  touch(): boolean;
  playing(): boolean;
  voices(): VoiceRow[];
  setMuted(id: string, muted: boolean): void;
  openMap(): void;
}

export class Menu {
  readonly main: Dialog;
  readonly settings: Dialog;
  private readonly controls: Dialog;
  private readonly voices: Dialog;
  private readonly note = h("p", { class: "catatan" });

  constructor(private readonly deps: MenuDeps) {
    const { dialogs } = deps;
    this.settings = dialogs.make({ title: "Pengaturan" }, settingsForm(deps.settings));
    this.controls = dialogs.make({ title: "Kontrol", onOpen: () => this.controls.body.replaceChildren(this.table()) });
    this.voices = dialogs.make({ title: "Suara teman", onOpen: () => this.drawVoices() });
    this.main = dialogs.make({ title: "Menu", className: "dialog-kecil", onOpen: () => text(this.note, deps.playing() ? "Permainan tetap berjalan. Air juga tetap naik." : "") },
      this.note,
      h("div", { class: "tumpuk" },
        button("Lanjut", () => this.main.close(), "utama", { "data-fokus": true }),
        button("Peta Jakarta", () => { this.main.close(); deps.openMap(); }),
        button("Pengaturan", () => this.settings.open()),
        button("Kontrol", () => this.controls.open()),
        button("Suara teman", () => this.voices.open()),
        button("Keluar dari armada", () => this.askLeave(), "bahaya")));
    for (const d of [this.settings, this.controls, this.voices, this.main]) keepKeys(d.el);
  }

  askLeave(): void {
    this.deps.dialogs.confirm("Keluar dari armada?", this.deps.playing() ? "Temanmu harus melanjutkan perjalanan tanpa kamu." : "Kamu bisa masuk lagi dengan kode yang sama selama masih ada tempat.",
      "Keluar", () => { this.deps.dialogs.closeAll(); this.deps.actions.leave(); });
  }

  private table(): HTMLElement {
    const touch = this.deps.touch();
    return h("table", { class: "kontrol" }, h("tbody", {}, ...KEYS.map(([what, key, tap]) => h("tr", {}, h("th", { scope: "row" }, what), h("td", {}, touch ? tap : key)))));
  }

  private drawVoices(): void {
    const rows = this.deps.voices();
    const list: Child[] = rows.map((r) => {
      const state = h("small", {});
      const b = button("", () => {
        r.muted = !r.muted;
        this.deps.setMuted(r.id, r.muted);
        draw();
      });
      const draw = (): void => {
        text(b, r.muted ? "Bunyikan" : "Bisukan");
        b.setAttribute("aria-label", `${r.muted ? "Bunyikan" : "Bisukan"} ${r.name}`);
        text(state, r.muted ? "dibisukan" : "terdengar");
      };
      draw();
      return h("li", {}, ponco(r.color), h("span", {}, r.name, state), b);
    });
    this.voices.body.replaceChildren(rows.length
      ? h("div", {}, h("ul", { class: "suara" }, ...list), h("p", { class: "catatan" }, "Hanya kamu yang tidak mendengar dan tidak melihat pesannya."))
      : h("p", {}, "Belum ada teman di armada ini."));
  }
}
