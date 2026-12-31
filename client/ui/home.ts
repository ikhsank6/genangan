import { CODE_ALPHABET, CODE_LENGTH, COLORS, colorHex, NAME, VEHICLES, type ColorId } from "../../shared/config.ts";
import { MISI, misi, RUTE, type MisiId } from "../../shared/map.ts";
import type { ArmadaView, PlayerView } from "../../shared/state.ts";
import { NetError, type AppActions, type Choice } from "../contracts.ts";
import { penungguOf } from "./cerita.ts";
import { attr, busy, button, h, keepKeys, show, style, text } from "./dom.ts";
import { Garage } from "./garage.ts";
import { icon } from "./icons.ts";
import { balon, Layar } from "./layar.ts";
import { faceImage, setFace } from "./portraits.ts";

const SEATS = 4;

/** Isi rambu judul di layar depan, muat, dan galat. */
export const judul = (): HTMLElement[] => [h("h1", {}, "OTW!"), h("p", {}, "Terjang Banjir")];
const KEY = "armada.misi";
function savedMisi(): MisiId {
  try {
    return misi(localStorage.getItem(KEY) ?? "").id;
  } catch {
    return MISI[0].id;
  }
}

/** Menerima kode, atau tautan undangan yang ditempel utuh. */
function cleanCode(raw: string): string {
  const link = /[?&]armada=([^&#\s]+)/i.exec(raw);
  return [...(link ? link[1] : raw).toUpperCase()].filter((c) => CODE_ALPHABET.includes(c)).join("").slice(0, CODE_LENGTH);
}

/** Satu orang di ruang: wajah, nama, dan kendaraan atau keadaannya. */
class Seat {
  readonly el = h("li", { hidden: true });
  private readonly face = faceImage();
  private readonly name = h("b", {});
  private readonly state = h("span", {});
  constructor() {
    this.el.append(h("span", { class: "wajah" }, this.face), this.name, this.state);
  }
  set(p: PlayerView | undefined, mine: boolean): void {
    show(this.el, p !== undefined);
    if (!p) return;
    const color = p.color.startsWith("#") ? p.color : colorHex(p.color);
    style(this.el, "--warna", color);
    setFace(this.face, color, p.status === "putus" ? "capek" : p.status === "lobi" ? "senang" : "biasa");
    text(this.name, mine ? `${p.name} (kamu)` : p.name);
    text(this.state, p.status === "putus" ? "putus" : p.status === "memuat" ? `memuat ${Math.round(p.loadPct)}%` : VEHICLES[p.pick].label);
  }
}

export interface HomeDeps {
  actions: AppActions;
  openSettings(): void;
  openMenu(): void;
  openGuide(): void;
  openMap(): void;
  copyInvite(): void;
  /** Warga dan kendaraan yang sedang dipilih, untuk pemandangan jalan di kanan. */
  onColor(hex: string): void;
  onPick(c: Choice): void;
}
/** Pilihan misi di rambu judul: nama daerahnya, lalu tujuannya di baris panah. */
class Tujuan {
  readonly el: HTMLElement[];
  now: MisiId = savedMisi();
  private readonly inputs: HTMLInputElement[];
  private readonly goal = h("b", {});

  constructor(private readonly onPick: (id: MisiId) => void) {
    this.inputs = MISI.map((m) => h("input", { type: "radio", name: "misi", value: m.id, onchange: () => this.choose(m.id) }));
    this.el = [h("p", { class: "rambu-arah", "aria-live": "polite" }, icon("lurus"), this.goal, h("span", {}, "sebelum 19.00")),
      h("fieldset", { class: "misi" }, h("legend", { class: "hanya-pembaca" }, "Misi"), ...MISI.map((m, i) => h("label", {}, this.inputs[i], h("span", {}, m.judul))))];
    this.show(this.now, true);
  }

  /** `free` = pemain ini boleh menggantinya. */
  show(id: MisiId, free: boolean): void {
    text(this.goal, misi(id).tujuan);
    this.inputs.forEach((i) => {
      i.checked = i.value === id;
      i.disabled = !free;
    });
  }

  private choose(id: MisiId): void {
    this.now = id;
    this.show(id, true);
    try {
      localStorage.setItem(KEY, id);
    } catch {
      // Mode privat bisa menolak penyimpanan.
    }
    this.onPick(id);
  }
}

type Trip = "sendiri" | "ajak" | "ikut";

/** Satu layar depan: siapa kamu, siapa yang menunggu, berangkat. Di dalam ruang, isinya berganti menjadi daftar teman. */
export class Home {
  readonly screen: Layar;
  readonly garage: Garage;
  private readonly tujuan: Tujuan;
  private readonly faces = new Map<ColorId, { input: HTMLInputElement; img: HTMLElement }>();
  private readonly who = h("span", {});
  private readonly plea = h("span", {});
  private readonly name = h("input", { type: "text", id: "nama", name: "nama", class: "isian plat", autocomplete: "off", spellcheck: "false", maxlength: NAME.max, "aria-describedby": "depan-galat" });
  private readonly code = h("input", { type: "text", id: "kode", name: "kode", class: "isian", autocomplete: "off", autocapitalize: "characters", spellcheck: "false", "aria-describedby": "depan-galat" });
  private readonly codeField = h("label", { class: "isi" }, "Kode dari teman", this.code);
  private readonly me: HTMLElement;
  private readonly crew: HTMLElement;
  private readonly seats = Array.from({ length: SEATS }, () => new Seat());
  private readonly roomCode = h("strong", {});
  private readonly note = h("p", { class: "catatan", "aria-live": "polite" });
  private readonly main = h("button", { type: "submit", class: "tombol tombol-utama tombol-besar" });
  private readonly invite: HTMLButtonElement;
  private readonly swap: HTMLButtonElement;
  private readonly leave: HTMLButtonElement;
  private readonly error = h("p", { class: "galat", id: "depan-galat", role: "alert" });
  private readonly reload = button("Muat ulang halaman", () => location.reload(), "biasa", { hidden: true });
  private readonly progress = h("span", { hidden: true });
  private picked: ColorId = COLORS[0].id;
  private joining = false;
  private room = false;
  private busy = false;
  /** Pilihan kendaraan sudah dicocokkan dengan server sejak masuk ruang. */
  private agreed = false;

  constructor(private readonly deps: HomeDeps) {
    const { actions } = deps;
    this.garage = new Garage((c) => {
      deps.onPick(c);
      if (this.room) actions.pickVehicle(c);
    });
    this.tujuan = new Tujuan((id) => actions.pickMisi(id));
    const people = h("fieldset", { class: "warga" }, h("legend", { class: "hanya-pembaca" }, "Warga yang kamu mainkan"), ...COLORS.map((c) => {
      const img = faceImage();
      const input = h("input", { type: "radio", name: "warga", value: c.id, onchange: () => this.pick(c.id) });
      this.faces.set(c.id, { input, img });
      return h("label", {}, input, h("span", { class: "wajah" }, img), h("span", { class: "warga-nama" }, c.tokoh));
    }));
    this.me = h("div", { class: "diri" }, people, h("div", { "aria-live": "polite" }, balon(this.who, this.plea)), h("label", { class: "isi" }, "Nama kamu", this.name), this.codeField);
    this.crew = h("div", { class: "regu" }, h("ul", { "aria-label": "Yang ikut" }, ...this.seats.map((x) => x.el)),
      h("p", { class: "ajak-kode" }, h("span", {}, "Kode"), this.roomCode, button("Salin tautan", deps.copyInvite)), this.note);
    this.invite = button("Ajak teman", () => void this.go("ajak"));
    this.swap = button("Punya kode", () => {
      this.setJoining(!this.joining);
      if (this.joining) this.code.focus();
    });
    this.leave = button("Keluar", () => actions.leave());
    const form = h("form", { novalidate: true, onsubmit: (e: SubmitEvent) => {
      e.preventDefault();
      if (this.room) actions.start();
      else void this.go(this.joining ? "ikut" : "sendiri");
    } }, this.me, this.crew, this.main, this.error, this.reload,
      h("div", { class: "kecil" }, this.invite, this.swap, this.leave),
      h("div", { class: "tautan" }, button("Cara main", deps.openGuide, "teks"), button("Peta banjir", deps.openMap, "teks"), button("Pengaturan", () => (this.room ? deps.openMenu() : deps.openSettings()), "teks")));
    keepKeys(form, (e) => e.key.startsWith("Arrow"));
    this.screen = new Layar("depan", [...judul(), ...this.tujuan.el],
      [form, h("p", { class: "pengingat" }, "Ini hanya permainan. Di dunia nyata, jangan terobos banjir. ", this.progress)], this.garage.el);

    this.code.addEventListener("input", () => {
      this.code.value = cleanCode(this.code.value);
      text(this.error, "");
    });
    this.name.addEventListener("input", () => text(this.error, ""));
    const me = actions.identity();
    // Nama tokoh dipakai kalau kolomnya kosong, jadi nama itu tidak dikembalikan sebagai nama pemain.
    if (me && !COLORS.some((c) => c.tokoh === me.name)) this.name.value = me.name;
    this.code.value = cleanCode(actions.invitedCode);
    this.setJoining(this.code.value !== "");
    this.pick(COLORS.find((c) => c.id === me?.color || c.hex === me?.color)?.id ?? COLORS[Math.floor(Math.random() * COLORS.length)].id);
  }

  /** `room` = sudah berada di ruang. Selama keberangkatan sendiri disiapkan, isinya tidak ikut berganti. */
  shown(room: boolean): void {
    this.room = room && !this.busy;
    if (!room) {
      this.agreed = false;
      this.tujuan.show(this.tujuan.now, true);
      if (RUTE.id !== this.tujuan.now) this.deps.actions.pickMisi(this.tujuan.now);
    }
    this.arrange();
    this.deps.onColor(colorHex(this.picked));
    this.deps.onPick(this.garage.now);
  }

  loading(pct: number): void {
    show(this.progress, pct < 100);
    text(this.progress, `Menyiapkan jalan ${Math.round(pct)}%.`);
  }

  update(state: ArmadaView, myId: string): void {
    const all: PlayerView[] = [];
    state.players.forEach((p) => all.push(p));
    const me = state.players.get(myId);
    const others = all.filter((p) => p.id !== myId);
    [me, ...others].slice(0, SEATS).forEach((p, i) => this.seats[i].set(p, i === 0));
    for (let i = others.length + 1; i < SEATS; i++) this.seats[i].set(undefined, false);
    text(this.roomCode, state.code);
    this.tujuan.show(state.misi, state.hostId === myId);
    const late = others.filter((p) => p.status !== "lobi").map((p) => p.name);
    text(this.note, others.length === 0 ? "Teman juga bisa menyusul di tengah jalan." : late.length ? `${late.join(" dan ")} menyusul di jalan.` : "Siapa pun boleh menekan Berangkat.");
    if (!me || this.agreed) return;
    this.agreed = true;
    const { type, style: look } = this.garage.now;
    if (me.status === "lobi" && (me.pick !== type || me.style !== look)) this.deps.actions.pickVehicle(this.garage.now);
  }

  private pick(id: ColorId): void {
    this.picked = id;
    const who = COLORS.find((c) => c.id === id)!;
    const waiting = penungguOf(id);
    text(this.who, waiting.nama);
    text(this.plea, waiting.awal);
    this.name.placeholder = who.tokoh;
    for (const c of COLORS) {
      const f = this.faces.get(c.id)!;
      f.input.checked = c.id === id;
      setFace(f.img, c.hex, c.id === id ? "senang" : "biasa");
    }
    this.deps.onColor(who.hex);
  }

  private setJoining(on: boolean): void {
    this.joining = on;
    text(this.error, "");
    this.arrange();
  }

  private arrange(): void {
    const { room, joining } = this;
    show(this.me, !room);
    show(this.crew, room);
    show(this.codeField, joining);
    show(this.invite, !room && !joining);
    show(this.swap, !room);
    show(this.leave, room);
    text(this.swap, joining ? "Main sendiri" : "Punya kode");
    if (!this.busy) this.main.textContent = joining && !room ? "Ikut teman" : room ? "Berangkat" : "OTW, berangkat";
  }

  private async go(trip: Trip): Promise<void> {
    if (this.busy) return;
    const { actions } = this.deps;
    const name = this.name.value.trim() || this.name.placeholder;
    if (name.length < NAME.min) {
      text(this.error, `Isi nama minimal ${NAME.min} huruf.`);
      this.name.focus();
      return;
    }
    const code = this.code.value;
    if (trip === "ikut" && code.length !== CODE_LENGTH) {
      text(this.error, `Kode teman terdiri dari ${CODE_LENGTH} huruf dan angka.`);
      this.code.focus();
      return;
    }
    this.busy = true;
    attr(this.invite, "disabled", "");
    show(this.reload, false);
    // Tombolnya sendiri yang mengabarkan, jadi layarnya tidak perlu berganti selama menunggu.
    const failed = await busy(trip === "ajak" ? this.invite : this.main, trip === "ajak" ? "Tunggu…" : "Menyiapkan jalan…", this.error, async () => {
      await actions.signIn(name, this.picked);
      if (trip === "ikut") return actions.joinArmada(code, this.garage.now);
      await actions.createArmada(this.garage.now, this.tujuan.now);
      if (trip === "sendiri") actions.start();
    });
    this.busy = false;
    attr(this.invite, "disabled", null);
    if (failed instanceof NetError && failed.code === "VERSION_MISMATCH") show(this.reload, true);
    // Yang mengajak atau ikut teman melihat daftar regunya setelah ruangnya siap.
    if (!failed && trip !== "sendiri") this.shown(true);
    else this.arrange();
  }
}
