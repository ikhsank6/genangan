import { colorHex, RIDE, STYLES, styleFor, VEHICLES, VEHICLE_TYPES, type VehicleSpec, type VehicleType } from "../../shared/config.ts";
import type { ArmadaView, PlayerView } from "../../shared/state.ts";
import type { AppActions } from "../contracts.ts";
import { ChooseScreen, Headline, smallTiles, StatStrip, Tiles, type Stat } from "./choose.ts";
import { button, cls, h, show, style, text } from "./dom.ts";
import { faceImage, portrait, setFace } from "./portraits.ts";

const FRIENDS = 3;

const kmh = (v: number): string => String(Math.round(v * 3.6));
const cm = (v: number): string => String(Math.round(v * 100));
interface Rate { label: string; unit: string; of(s: VehicleSpec): number; say(v: number): string }
const RATES: readonly Rate[] = [
  { label: "Laju", unit: "km/jam", of: (s) => s.fast, say: kmh },
  { label: "Air dalam", unit: "km/jam", of: (s) => s.deep, say: kmh },
  // Yang tidak bermesin tidak bisa mogok.
  { label: "Tahan air", unit: "cm", of: (s) => s.limit ?? Infinity, say: cm },
  { label: "Lompat", unit: "cm", of: (s) => s.jump ** 2 / (2 * RIDE.gravity), say: cm }
];
/** Ruasnya dihitung terhadap nilai tertinggi di antara kendaraan. */
const STATS = Object.fromEntries(VEHICLE_TYPES.map((type) => [type, RATES.map((r): Omit<Stat, "label"> => {
  const v = r.of(VEHICLES[type]);
  const values = VEHICLE_TYPES.map((t) => r.of(VEHICLES[t]));
  const top = Math.max(...values.filter(Number.isFinite));
  return { value: v === Infinity ? "bebas" : r.say(v), unit: v === Infinity ? "" : r.unit, part: Math.min(1, v / top), best: v === Math.max(...values) };
})])) as Record<VehicleType, Omit<Stat, "label">[]>;

const playersOf = (s: ArmadaView): PlayerView[] => {
  const list: PlayerView[] = [];
  s.players.forEach((p) => list.push(p));
  return list;
};
const hexOf = (p: PlayerView): string => (p.color.startsWith("#") ? p.color : colorHex(p.color));

/** Wajah teman di kanan atas: nama, dan satu kata tentang keadaannya. */
class Friend {
  readonly el = h("li", { class: "teman", hidden: true });
  private readonly face = faceImage();
  private readonly name = h("b", {});
  private readonly state = h("span", {});

  constructor() {
    this.el.append(h("span", { class: "petak-gambar" }, this.face), this.name, this.state);
  }
  set(p: PlayerView | undefined): void {
    show(this.el, p !== undefined);
    if (!p) return;
    const lost = p.status === "putus";
    const color = hexOf(p);
    style(this.el, "--warna", color);
    setFace(this.face, color, lost ? "capek" : p.status === "lobi" ? "senang" : "biasa");
    text(this.name, p.name);
    text(this.state, lost ? "putus" : p.status === "memuat" ? `${Math.round(p.loadPct)}%` : VEHICLES[p.pick].label);
  }
}

export interface LobbyDeps {
  actions: AppActions;
  openInvite(): void;
  openMenu(): void;
  /** Kendaraan yang sedang dilihat, supaya panggung 3D menampilkannya. */
  onPick(type: VehicleType, style: number): void;
}

/** Pos Siaga: pilih kendaraan, lalu berangkat. */
export class Lobby {
  readonly screen: ChooseScreen;
  private readonly headline: Headline;
  private readonly strip = new StatStrip(RATES.map((r) => r.label));
  private readonly tiles: Tiles<VehicleType>;
  private readonly looks = h("fieldset", { class: "rupa", hidden: true });
  private looksOf: VehicleType | "" = "";
  private readonly friends = Array.from({ length: FRIENDS }, () => new Friend());
  private readonly go: HTMLButtonElement;
  private readonly note = h("p", { class: "catat", id: "catatan-lobi", "aria-live": "polite" });
  private readonly styles: Record<VehicleType, number> = { motor: 0, suv: 0, gerobak: 0, perahu: 0 };

  constructor(private readonly deps: LobbyDeps) {
    this.headline = new Headline("Pilih kendaraan", this.looks);
    this.go = button("Berangkat", () => deps.actions.start(), "utama", { "aria-describedby": "catatan-lobi" });
    this.tiles = new Tiles("Kendaraan yang kamu bawa", "kendaraan",
      VEHICLE_TYPES.map((id) => ({ id, label: VEHICLES[id].label, picture: portrait(id, 0) })),
      (id) => this.choose(id), () => this.go.focus());
    this.screen = new ChooseScreen("lobi", [
      h("ul", { class: "regu-lobi", "aria-label": "Teman" }, ...this.friends.map((f) => f.el)),
      button("Ajak teman", deps.openInvite, "gelap"), button("Menu", deps.openMenu, "gelap")
    ], [this.headline.el, this.strip.el, this.tiles.el, h("div", { class: "langkah" }, this.go, this.note)]);
  }

  private choose(type: VehicleType, look = this.styles[type]): void {
    // Layar berganti saat ditekan, tidak menunggu jawaban server.
    this.draw(type, look);
    this.deps.actions.pickVehicle(type, look);
  }

  private draw(type: VehicleType, look: number): void {
    const spec = VEHICLES[type];
    this.styles[type] = look;
    this.tiles.set(type);
    this.headline.set(spec.label, spec.kalimat);
    this.strip.set(STATS[type]);
    if (type !== this.looksOf) {
      this.looksOf = type;
      const list = STYLES[type].length > 1 ? STYLES[type] : [];
      show(this.looks, list.length > 0);
      style(this.headline.el, "--rupa", String(Math.ceil(list.length / 2)));
      this.looks.replaceChildren(...smallTiles(`Rupa ${spec.label.toLowerCase()}. Kemampuannya sama.`, "rupa",
        list.map((g) => ({ ...g, picture: portrait(type, g.id) })), (id) => this.choose(type, id)));
    }
    for (const input of this.looks.querySelectorAll("input")) input.checked = Number(input.value) === look;
    this.deps.onPick(type, look);
  }

  update(state: ArmadaView, myId: string): void {
    const others = playersOf(state).filter((p) => p.id !== myId);
    this.friends.forEach((f, i) => f.set(others[i]));
    const me = state.players.get(myId);
    if (!me) return;
    this.draw(me.pick, styleFor(me.pick, me.style));

    // Saat menghitung mundur, layarnya milik jalan di depan.
    cls(this.screen.el, "berangkat", state.phase === "countdown");
    const late = others.filter((p) => p.status !== "lobi").map((p) => p.name);
    text(this.note, late.length ? `${late.join(" dan ")} menyusul di jalan.` : "");
  }
}
