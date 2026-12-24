import { hasUpgrade, rupiah, STYLES, styleFor, TOOL_IDS, TOOLS, UPGRADE_IDS, UPGRADES, VEHICLES, VEHICLE_TYPES, type ToolId, type VehicleType } from "../../shared/config.ts";
import type { ArmadaView, PlayerView } from "../../shared/state.ts";
import type { AppActions } from "../contracts.ts";
import type { Dialogs } from "./dialog.ts";
import { attr, button, cls, h, kain, ponco, show, text, tint } from "./dom.ts";
import { portrait } from "./portraits.ts";

type Tab = "kendaraan" | "alat" | "bengkel";
const TABS: readonly (readonly [Tab, string])[] = [["kendaraan", "Kendaraan"], ["alat", "Alat"], ["bengkel", "Bengkel"]];

const playersOf = (s: ArmadaView): PlayerView[] => {
  const list: PlayerView[] = [];
  s.players.forEach((p) => list.push(p));
  return list;
};

/** Alasan belum bisa berangkat, sama urutannya dengan pemeriksaan di server. */
export function whyNotStart(state: ArmadaView): string {
  const all = playersOf(state);
  const active = all.filter((p) => p.status !== "putus");
  if (active.length < state.minPlayers) return `Butuh minimal ${state.minPlayers} pemain untuk berangkat.`;
  if (active.length < all.length) return "Masih ada pemain yang sedang menyambung ulang.";
  if (!active.some((p) => p.pick !== "" && VEHICLES[p.pick].engine)) return "Pilih minimal satu motor atau mobil.";
  const waiting = active.find((p) => !p.ready);
  return waiting ? `${waiting.name} belum siap.` : "";
}

interface Row { el: HTMLElement; icon: SVGSVGElement; name: HTMLElement; role: HTMLElement; state: HTMLElement; pick: HTMLElement; mute: HTMLButtonElement; kick: HTMLButtonElement }
export interface LobbyDeps {
  actions: AppActions;
  dialogs: Dialogs;
  muted: ReadonlySet<string>;
  setMuted(id: string, muted: boolean): void;
  toast(text: string): void;
  openMap(): void;
  openMenu(): void;
  leave(): void;
  onFold(): void;
}

export class Lobby {
  readonly el: HTMLElement;
  readonly side: HTMLElement;
  readonly cloth: HTMLElement;
  private url = "";
  private code = "";
  private me: PlayerView | null = null;
  private readonly styles: Record<VehicleType, number> = { motor: 0, suv: 0, gerobak: 0, perahu: 0 };
  private readonly rows = new Map<string, Row>();
  private readonly codeText = h("strong", { class: "kode-besar" });
  private readonly count = h("span", {});
  private readonly list = h("ul", { class: "lobi-tim" });
  private readonly alone = h("p", { class: "catatan" });
  private readonly tabs = new Map<Tab, { tab: HTMLButtonElement; panel: HTMLElement }>();
  private readonly picks = new Map<VehicleType | "", HTMLInputElement>();
  private readonly detail = h("p", { class: "lobi-sifat" });
  private readonly styleBox = h("fieldset", { class: "gaya", hidden: true });
  private styleType: VehicleType | "" = "";
  private readonly tools = new Map<ToolId, HTMLButtonElement>();
  private readonly money = h("strong", {});
  private readonly shop = new Map<string, { buy: HTMLButtonElement; note: HTMLElement; row: HTMLElement }>();
  private readonly ready: HTMLButtonElement;
  private readonly start: HTMLButtonElement;
  private readonly reason = h("p", { class: "lobi-alasan", id: "alasan", "aria-live": "polite" });
  private readonly fold: HTMLButtonElement;

  constructor(private readonly deps: LobbyDeps) {
    const { actions } = deps;
    const share = button("Bagikan", () => void this.share());
    this.fold = button("Sembunyikan pilihan", () => this.setFolded(!this.el.classList.contains("terlipat")), "gelap", { "aria-expanded": "true", class: "lobi-lipat" });
    const side = this.side = h("section", { class: "lobi-kiri panel", "aria-label": "Armada" },
      h("div", { class: "lobi-kode" }, h("span", {}, "Kode armada"), this.codeText,
        h("div", { class: "baris" }, button("Salin", () => void this.copy(), "gelap"), share)),
      h("div", { class: "lobi-anggota" }, h("h2", {}, "Tim ", this.count), this.list, this.alone),
      h("div", { class: "baris lobi-bawah" }, button("Peta", deps.openMap, "gelap"), button("Menu", deps.openMenu, "gelap"), button("Keluar", deps.leave, "gelap")));
    share.classList.replace("tombol-biasa", "tombol-gelap");

    this.ready = button("Siap", () => { if (this.me) actions.setReady(!this.me.ready); }, "utama");
    this.start = button("Berangkat", () => {
      if (this.start.getAttribute("aria-disabled") !== "true") actions.start();
    }, "utama", { "aria-describedby": "alasan" });

    const tabBar = h("div", { class: "tab-baris", role: "tablist", "aria-label": "Persiapan", onkeydown: (e: KeyboardEvent) => this.tabKey(e) });
    const body = h("div", { class: "lobi-gulir" });
    const panels: Record<Tab, HTMLElement> = { kendaraan: this.vehiclePanel(), alat: this.toolPanel(), bengkel: this.shopPanel() };
    for (const [id, label] of TABS) {
      const tab = h("button", { type: "button", class: "tab", role: "tab", id: `tab-${id}`, "aria-controls": `isi-${id}`, onclick: () => this.openTab(id) }, label);
      const panel = panels[id];
      for (const [k, v] of [["role", "tabpanel"], ["id", `isi-${id}`], ["aria-labelledby", `tab-${id}`]]) panel.setAttribute(k, v);
      this.tabs.set(id, { tab, panel });
      tabBar.append(tab);
      body.append(panel);
    }
    const cloth = this.cloth = kain({ class: "kain-lobi", "aria-label": "Persiapan" }, h("h1", { class: "judul judul-kecil" }, "Pos Siaga"), tabBar, body,
      h("footer", { class: "lobi-kaki" }, this.reason, h("div", { class: "baris" }, this.ready, this.start)));
    this.el = h("div", { class: "lobi", hidden: true }, side, cloth, this.fold);
    this.openTab("kendaraan");
  }

  get folded(): boolean {
    return this.el.classList.contains("terlipat");
  }

  private setFolded(on: boolean): void {
    cls(this.el, "terlipat", on);
    text(this.fold, on ? "Buka pilihan" : "Sembunyikan pilihan");
    attr(this.fold, "aria-expanded", String(!on));
    this.deps.onFold();
  }

  private openTab(id: Tab): void {
    for (const [key, { tab, panel }] of this.tabs) {
      attr(tab, "aria-selected", String(key === id));
      attr(tab, "tabindex", key === id ? "0" : "-1");
      show(panel, key === id);
    }
  }

  private tabKey(e: KeyboardEvent): void {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const now = TABS.findIndex(([id]) => this.tabs.get(id)!.tab === document.activeElement);
    const next = TABS[(now + step + TABS.length) % TABS.length][0];
    this.openTab(next);
    this.tabs.get(next)!.tab.focus();
    e.preventDefault();
  }

  // ---------- Kendaraan ----------

  private vehiclePanel(): HTMLElement {
    const option = (type: VehicleType | ""): HTMLElement => {
      const input = h("input", { type: "radio", name: "kendaraan", value: type, onchange: () => this.deps.actions.pickVehicle(type, type ? this.styles[type] : 0) });
      this.picks.set(type, input);
      return type
        ? h("label", { class: "kartu" }, input, portrait(type, 0), h("b", {}, VEHICLES[type].label))
        : h("label", { class: "kartu kartu-tanpa" }, input, h("b", {}, "Menumpang teman"));
    };
    return h("div", {},
      h("fieldset", { class: "kartu-kisi" }, h("legend", { class: "hanya-pembaca" }, "Kendaraan yang kamu bawa"), ...VEHICLE_TYPES.map(option), option("")),
      this.detail, this.styleBox);
  }

  private drawStyles(type: VehicleType | "", style: number): void {
    if (type !== this.styleType) {
      this.styleType = type;
      const list = type ? STYLES[type] : [];
      show(this.styleBox, list.length > 1);
      this.styleBox.dataset.jumlah = String(list.length);
      this.styleBox.replaceChildren(...(type && list.length > 1 ? [
        h("legend", {}, `Gaya ${VEHICLES[type].label.toLowerCase()}`),
        h("p", { class: "catatan" }, "Rupa saja yang berbeda, kemampuannya sama."),
        h("div", { class: "gaya-kisi" }, ...list.map((g) => h("label", { class: "kartu" },
          h("input", { type: "radio", name: "gaya", value: g.id, onchange: () => { this.styles[type] = g.id; this.deps.actions.pickVehicle(type, g.id); } }), portrait(type, g.id), h("b", {}, g.label))))
      ] : []));
    }
    for (const input of this.styleBox.querySelectorAll("input")) input.checked = Number(input.value) === style;
  }

  // ---------- Alat ----------

  private toolPanel(): HTMLElement {
    return h("div", {}, h("p", { class: "catatan" }, "Bawa dua alat. Alat baru menggantikan yang lebih dulu dipilih."),
      h("div", { class: "alat-kisi" }, ...TOOL_IDS.map((id) => {
        const b = h("button", { type: "button", class: "alat", onclick: () => {
          const me = this.me;
          if (me && me.toolA !== id && me.toolB !== id) this.deps.actions.pickTools(me.toolB, id);
        } }, h("b", {}, TOOLS[id].label), h("span", {}, TOOLS[id].use), h("i", {}));
        this.tools.set(id, b);
        return b;
      })));
  }

  // ---------- Bengkel ----------

  private shopPanel(): HTMLElement {
    return h("div", {}, h("p", { class: "kas" }, "Kas armada ", this.money),
      h("p", { class: "catatan" }, "Kas bertambah dari titipan yang sampai di posko. Peningkatan berlaku untuk seluruh armada."),
      h("ul", { class: "bengkel" }, ...UPGRADE_IDS.map((id) => {
        const u = UPGRADES[id];
        const note = h("small", {});
        const buy = button("Beli", () => { if (buy.getAttribute("aria-disabled") !== "true") this.deps.actions.buyUpgrade(id); }, "biasa", { "aria-label": `Beli ${u.label}, ${rupiah(u.price)}` });
        const row = h("li", {}, h("div", {}, h("b", {}, u.label), h("span", {}, `${VEHICLES[u.vehicle].label}. ${u.use}.`), note), h("div", { class: "harga" }, h("span", {}, rupiah(u.price)), buy));
        this.shop.set(id, { buy, note, row });
        return row;
      })));
  }

  // ---------- Kode ----------

  private async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.url || this.code);
      this.deps.toast("Tautan undangan disalin.");
    } catch {
      this.deps.toast(`Tidak bisa menyalin. Sebutkan kodenya: ${this.code}`);
    }
  }

  private async share(): Promise<void> {
    if (!navigator.share) return this.copy();
    try {
      await navigator.share({ title: "Banjir Jakarta: Survival Armada", text: `Ikut armadaku, kodenya ${this.code}.`, url: this.url });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) await this.copy();
    }
  }

  // ---------- State ----------

  update(state: ArmadaView, myId: string, inviteUrl: string): void {
    this.url = inviteUrl;
    this.code = state.code;
    text(this.codeText, state.code);
    const players = playersOf(state);
    const host = state.hostId === myId;
    const me = (this.me = state.players.get(myId) ?? null);
    text(this.count, `${players.length} orang`);
    show(this.alone, players.length < 2);
    text(this.alone, state.minPlayers > 1
      ? "Belum ada teman. Bagikan kodenya supaya mereka bisa masuk."
      : "Kamu sendirian, tapi tetap bisa berangkat. Tenaga dorongmu dihitung dua orang.");

    const seen = new Set<string>();
    for (const p of players) {
      seen.add(p.id);
      this.drawRow(p, p.id === myId, p.id === state.hostId, host);
    }
    for (const [id, row] of this.rows) {
      if (seen.has(id)) continue;
      row.el.remove();
      this.rows.delete(id);
    }
    if (!me) return;

    const pick = me.pick;
    if (pick) this.styles[pick] = styleFor(pick, me.style);
    for (const [type, input] of this.picks) input.checked = type === pick;
    text(this.detail, pick ? `${VEHICLES[pick].strength}. ${VEHICLES[pick].weakness}. Muat ${VEHICLES[pick].seats} orang.` : "Kamu ikut di kendaraan teman, atau berjalan kaki.");
    this.drawStyles(pick, pick ? this.styles[pick] : 0);

    for (const [id, b] of this.tools) {
      const on = me.toolA === id || me.toolB === id;
      attr(b, "aria-pressed", String(on));
      text(b.lastElementChild!, on ? "dibawa" : "");
    }

    text(this.money, rupiah(state.money));
    for (const id of UPGRADE_IDS) {
      const { buy, note, row } = this.shop.get(id)!;
      const owned = hasUpgrade(state.upgrades, id);
      const lack = UPGRADES[id].price - state.money;
      cls(row, "punya", owned);
      show(buy, !owned);
      attr(buy, "aria-disabled", lack > 0 ? "true" : null);
      text(note, owned ? "Sudah terpasang" : lack > 0 ? `Kurang ${rupiah(lack)}` : "");
    }

    const counting = state.phase === "countdown";
    const why = whyNotStart(state);
    text(this.ready, me.ready ? "Batal siap" : "Siap");
    attr(this.ready, "aria-pressed", String(me.ready));
    cls(this.ready, "tombol-utama", !me.ready);
    cls(this.ready, "tombol-biasa", me.ready);
    show(this.start, host);
    attr(this.start, "aria-disabled", why || counting ? "true" : null);
    cls(this.start, "tombol-utama", me.ready);
    cls(this.start, "tombol-biasa", !me.ready);
    const hostName = state.players.get(state.hostId)?.name ?? "tuan rumah";
    text(this.reason, counting ? "Armada berangkat." : !me.ready ? (pick ? "Tekan Siap kalau pilihanmu sudah pas." : "Pilih kendaraan, atau menumpang teman.") : why || (host ? "Semua siap." : `Menunggu ${hostName} memberangkatkan.`));
  }

  private drawRow(p: PlayerView, mine: boolean, isHost: boolean, iAmHost: boolean): void {
    let row = this.rows.get(p.id);
    if (!row) {
      const icon = ponco(p.color);
      const name = h("b", {});
      const role = h("small", {}, "tuan rumah");
      const state = h("span", { class: "lobi-status" });
      const pick = h("span", { class: "lobi-pilihan" });
      const mute = button("Bisukan", () => this.deps.setMuted(p.id, !this.deps.muted.has(p.id)), "gelap");
      const kick = button("Keluarkan", () => this.deps.dialogs.confirm(`Keluarkan ${name.textContent}?`, "Pemain ini tidak bisa masuk lagi ke armada ini.", "Keluarkan", () => this.deps.actions.kick(p.id)), "gelap");
      const el = h("li", {}, icon, h("div", { class: "lobi-nama" }, name, role), state, pick, h("div", { class: "lobi-aksi" }, mute, kick));
      row = { el, icon, name, role, state, pick, mute, kick };
      this.rows.set(p.id, row);
      this.list.append(el);
    }
    tint(row.icon, p.color);
    text(row.name, mine ? `${p.name} (kamu)` : p.name);
    show(row.role, isHost);
    text(row.state, p.status === "putus" ? `menyambung ulang ${Math.ceil(p.timer)} dtk` : p.status === "memuat" ? `memuat ${Math.round(p.loadPct)}%` : p.ready ? "siap" : "belum siap");
    cls(row.el, "siap", p.ready && p.status !== "putus" && p.status !== "memuat");
    const styles = p.pick ? STYLES[p.pick] : [];
    text(row.pick, !p.pick ? "Belum membawa kendaraan" : styles.length > 1 ? `${VEHICLES[p.pick].label}, ${styles[styleFor(p.pick, p.style)].label}` : VEHICLES[p.pick].label);
    const muted = this.deps.muted.has(p.id);
    show(row.mute, !mine);
    text(row.mute, muted ? "Bunyikan" : "Bisukan");
    attr(row.mute, "aria-label", `${muted ? "Bunyikan" : "Bisukan"} ${p.name}`);
    show(row.kick, iAmHost && !mine);
    attr(row.kick, "aria-label", `Keluarkan ${p.name}`);
  }
}
