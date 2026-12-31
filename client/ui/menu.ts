import { RUTE } from "../../shared/map.ts";
import type { AppActions, SettingsStore } from "../contracts.ts";
import type { Dialog, Dialogs } from "./dialog.ts";
import { button, h, keepKeys, ponco, show, text } from "./dom.ts";
import { copyInvite, shareInvite, type Invite } from "./invite.ts";

const persen = (v: number): string => `${Math.round(v * 100)}%`;

function settingsForm(store: SettingsStore): HTMLElement {
  const now = store.get();
  const sync: (() => void)[] = [];

  const radios = <K extends "voiceMode">(key: K, legend: string, note: string, options: readonly (readonly [string, string])[]): HTMLElement => {
    const inputs = options.map(([value]) => h("input", { type: "radio", name: `atur-${key}`, value, checked: now[key] === value, onchange: () => store.set({ [key]: value }) }));
    sync.push(() => inputs.forEach((i) => { i.checked = i.value === store.get()[key]; }));
    return h("fieldset", { class: "atur" }, h("legend", {}, legend),
      h("div", { class: "pilihan" }, ...options.map(([, label], i) => h("label", {}, inputs[i], h("span", {}, label)))),
      note && h("p", { class: "catatan" }, note));
  };
  const slider = (key: "volume" | "voiceVolume", label: string, min: number, max: number): HTMLElement => {
    const out = h("output", {}, persen(now[key]));
    const input = h("input", { type: "range", min, max, step: 0.05, value: now[key], oninput: () => store.set({ [key]: Number(input.value) }) });
    sync.push(() => {
      input.value = String(store.get()[key]);
      text(out, persen(store.get()[key]));
      input.setAttribute("aria-valuetext", out.textContent ?? "");
    });
    return h("label", { class: "atur atur-geser" }, h("span", {}, label), out, input);
  };
  const check = (key: "reducedShake", label: string, note: string): HTMLElement => {
    const input = h("input", { type: "checkbox", checked: now[key], onchange: () => store.set({ [key]: input.checked }) });
    sync.push(() => { input.checked = store.get()[key]; });
    return h("label", { class: "atur atur-centang" }, input, h("span", {}, label, h("small", {}, note)));
  };

  const el = h("div", { class: "pengaturan" },
    slider("volume", "Volume suara permainan", 0, 1),
    slider("voiceVolume", "Volume suara teman", 0, 1),
    radios("voiceMode", "Mikrofon", "Mikrofon baru diminta saat pertama kali dipakai.", [["tekan", "Tahan untuk bicara"], ["terbuka", "Terus menyala"]]),
    check("reducedShake", "Kurangi guncangan kamera", "Kamera tetap tenang saat menabrak atau terperosok."));
  store.subscribe(() => sync.forEach((f) => f()));
  return el;
}

const goal = (): string => `Sampai di ${RUTE.tujuan} sebelum jam 19.00. Kamu boleh lewat jalan mana pun. Kendaraanmu maju sendiri, jadi kamu hanya belok dan mengerem.`;
/** Yang perlu diketahui sebelum main. Tombol lain ada di daftar di bawahnya. */
const GUIDE: readonly { key: string; tap: string; what: string; why: string }[] = [
  { key: "A D", tap: "Setir", what: "Belok", why: "Papan hijau menunjukkan jalan lain dan keadaannya. Pilih air yang terang, itu dangkal. Nasi bungkus menunjukkan jalurnya. Pusaran air itu lubang, hindari." },
  { key: "Spasi", tap: "Rem", what: "Rem", why: "Pelan saat ada ombak truk. Tahan terus untuk mundur." },
  { key: "Spasi", tap: "Hidupkan", what: "Hidupkan mesin", why: "Air dalam bikin mogok. Ketuk terus sampai airnya turun. Teman yang mogok di dekatmu juga bisa dibantu." }
];
const KEYS: readonly (readonly [string, string, string])[] = [
  ["Mundur", "Tahan Spasi atau S", "Tahan Rem"],
  ["Klakson", "H", "Tidak ada"],
  ["Roda perintah", "Tahan Q, lalu 1 sampai 8", "Perintah"],
  ["Bicara", "Tahan V", "Tahan Bicara"],
  ["Obrolan", "Enter", "Menu, lalu Tulis pesan"],
  ["Peta banjir", "M", "Menu, lalu Peta banjir"],
  ["Menu", "Esc", "Menu"]
];

export interface FriendRow { id: string; name: string; color: string; muted: boolean }
export interface MenuDeps {
  actions: AppActions;
  settings: SettingsStore;
  dialogs: Dialogs;
  touch(): boolean;
  playing(): boolean;
  friends(): FriendRow[];
  /** null = kodenya belum diketahui. */
  invite(): Invite | null;
  isHost(): boolean;
  toast(text: string): void;
  setMuted(id: string, muted: boolean): void;
  openMap(): void;
  openChat(): void;
}

export class Menu {
  readonly main: Dialog;
  readonly settings: Dialog;
  readonly guide: Dialog;
  readonly friends: Dialog;
  private readonly note = h("p", { class: "catatan" });
  /** Di papan ketik cukup menekan Enter. */
  private readonly write = button("Tulis pesan", () => { this.main.close(); this.deps.openChat(); });

  constructor(private readonly deps: MenuDeps) {
    const { dialogs } = deps;
    this.settings = dialogs.make({ title: "Pengaturan" }, settingsForm(deps.settings));
    this.guide = dialogs.make({ title: "Cara main", onOpen: () => this.guide.body.replaceChildren(...this.manual()) });
    this.friends = dialogs.make({ title: "Ajak teman", onOpen: () => this.drawFriends() });
    this.main = dialogs.make({ title: "Menu", className: "dialog-kecil", onOpen: () => {
      text(this.note, deps.playing() ? "Permainan tetap berjalan. Air juga tetap naik." : "");
      show(this.write, deps.touch() && deps.friends().length > 0);
    } },
      this.note,
      h("div", { class: "tumpuk" },
        button("Lanjut", () => this.main.close(), "utama", { "data-fokus": true }),
        button("Ajak teman", () => this.friends.open()),
        this.write,
        button("Peta banjir", () => { this.main.close(); deps.openMap(); }),
        button("Pengaturan", () => this.settings.open()),
        button("Cara main", () => this.guide.open()),
        button("Keluar dari armada", () => this.askLeave(), "bahaya")));
    for (const d of [this.settings, this.guide, this.friends, this.main]) keepKeys(d.el);
  }

  askLeave(): void {
    this.deps.dialogs.confirm("Keluar dari armada?", this.deps.friends().length === 0 ? "Perjalanan ini berakhir, karena kamu sendirian." : this.deps.playing() ? "Temanmu melanjutkan perjalanan tanpa kamu." : "Kamu bisa masuk lagi dengan kode yang sama selama masih ada tempat.",
      "Keluar", () => { this.deps.dialogs.closeAll(); this.deps.actions.leave(); });
  }

  private manual(): HTMLElement[] {
    const touch = this.deps.touch();
    const table = h("table", { class: "kontrol" }, h("tbody", {}, ...KEYS.map(([what, key, tap]) => h("tr", {}, h("th", { scope: "row" }, what), h("td", {}, touch ? tap : key)))));
    return [
      h("p", { class: "panduan-tujuan" }, goal()),
      h("ul", { class: "panduan" }, ...GUIDE.map((g) => h("li", {}, h("kbd", {}, touch ? g.tap : g.key), h("div", {}, h("b", {}, g.what), h("p", {}, g.why))))),
      h("p", {}, "Tiga bintang: sampai, sampai sebelum 19.00, dan kucing oren di atap mobil ikut selamat. Lewat saja di sampingnya. Mepet mobil dan lolos ombak menambah poin."),
      h("details", {}, h("summary", {}, "Tombol lain"), table)
    ];
  }

  private drawFriends(): void {
    const { invite, friends, isHost, setMuted, dialogs, actions, toast } = this.deps;
    const now = invite();
    const host = isHost();
    const rows = friends().map((r) => {
      const state = h("small", {});
      const mute = button("", () => {
        r.muted = !r.muted;
        setMuted(r.id, r.muted);
        draw();
      });
      const draw = (): void => {
        text(mute, r.muted ? "Bunyikan" : "Bisukan");
        mute.setAttribute("aria-label", `${r.muted ? "Bunyikan" : "Bisukan"} ${r.name}`);
        text(state, r.muted ? "suara dan pesannya dibisukan" : "suaranya terdengar");
      };
      draw();
      const kick = button("Keluarkan", () => dialogs.confirm(`Keluarkan ${r.name}?`, "Pemain ini tidak bisa masuk lagi ke armada ini.", "Keluarkan", () => { actions.kick(r.id); row.remove(); }), "bahaya", { "aria-label": `Keluarkan ${r.name}` });
      const row = h("li", {}, ponco(r.color), h("span", {}, r.name, state), mute, host && kick);
      return row;
    });
    this.friends.body.replaceChildren(
      h("p", {}, "Teman bisa menyusul kapan saja, juga di tengah jalan. Maksimal 4 orang."),
      now ? h("div", { class: "ajak-kode" }, h("span", {}, "Kode"), h("strong", {}, now.code)) : h("p", {}, "Kodenya belum terbaca. Minta dari teman yang mengajakmu."),
      ...(now ? [h("div", { class: "baris" }, button("Salin tautan", () => void copyInvite(now, toast), "utama", { "data-fokus": true }), button("Bagikan", () => void shareInvite(now, toast)))] : []),
      ...(rows.length ? [h("h3", {}, "Yang sedang ikut"), h("ul", { class: "suara" }, ...rows)] : []));
  }
}
