import { CODE_ALPHABET, CODE_LENGTH, COLORS, colorHex, NAME, type ColorId } from "../../shared/config.ts";
import { NetError, type AppActions } from "../contracts.ts";
import { ChooseScreen, Headline, Tiles } from "./choose.ts";
import { busy, button, h, keepKeys, show, text } from "./dom.ts";
import { faceImage, setFace } from "./portraits.ts";

/** Menerima kode, atau tautan undangan yang ditempel utuh. */
function cleanCode(raw: string): string {
  const link = /[?&]armada=([^&#\s]+)/i.exec(raw);
  return [...(link ? link[1] : raw).toUpperCase()].filter((c) => CODE_ALPHABET.includes(c)).join("").slice(0, CODE_LENGTH);
}

/** Beranda: pilih satu dari enam warga, lalu main. Warnanya sekaligus penanda pemain di server. */
export class Home {
  readonly screen: ChooseScreen;
  private readonly headline = new Headline("Pilih warga");
  private readonly faces = new Map<ColorId, HTMLImageElement>();
  private readonly tiles: Tiles<ColorId>;
  private readonly name = h("input", { type: "text", class: "isian", autocomplete: "nickname", spellcheck: "false", maxlength: NAME.max, "aria-describedby": "beranda-galat" });
  private readonly code = h("input", { type: "text", class: "isian", autocomplete: "off", autocapitalize: "characters", spellcheck: "false", "aria-describedby": "beranda-galat", size: CODE_LENGTH });
  private readonly codeField = h("label", { class: "isi-kode" }, "Kode teman", this.code);
  private readonly main = h("button", { type: "submit", class: "tombol tombol-utama" });
  private readonly swap: HTMLButtonElement;
  private readonly error = h("p", { class: "galat", id: "beranda-galat", role: "alert" });
  private readonly reload = button("Muat ulang halaman", () => location.reload(), "biasa", { hidden: true });
  private readonly progress = h("span", { hidden: true });
  private picked: ColorId = COLORS[0].id;
  private joining = false;
  private locked = false;

  constructor(private readonly actions: AppActions, openSettings: () => void, private readonly onColor: (hex: string) => void) {
    this.tiles = new Tiles("Warga yang kamu mainkan", "warga", COLORS.map((c) => {
      const picture = faceImage();
      this.faces.set(c.id, picture);
      return { id: c.id, label: c.tokoh, picture, color: c.hex };
    }), (id) => this.pick(id), () => (this.joining && this.code.value.length < CODE_LENGTH ? this.code : this.main).focus());
    this.swap = button("Ikut teman", () => {
      this.setJoining(!this.joining);
      if (this.joining) this.code.focus();
    }, "gelap");
    this.code.addEventListener("input", () => {
      this.code.value = cleanCode(this.code.value);
      text(this.error, "");
    });
    this.name.addEventListener("input", () => text(this.error, ""));

    const form = h("form", { class: "langkah", novalidate: true, onsubmit: (e: SubmitEvent) => { e.preventDefault(); void this.go(); } },
      h("label", { class: "isi-nama" }, "Nama kamu", this.name), this.codeField, this.main);
    this.screen = new ChooseScreen("beranda", [this.swap, button("Pengaturan", openSettings, "gelap")], [
      this.headline.el, this.tiles.el, form, this.error, this.reload,
      h("p", { class: "pengingat" }, "Ini hanya permainan, bukan info banjir. Di dunia nyata, jangan diterobos. ", this.progress)
    ]);
    keepKeys(form);

    const me = actions.identity();
    // Nama tokoh dipakai kalau kolomnya kosong, jadi nama itu tidak dikembalikan sebagai nama pemain.
    if (me && !COLORS.some((c) => c.tokoh === me.name)) this.name.value = me.name;
    this.code.value = cleanCode(actions.invitedCode);
    this.setJoining(this.code.value !== "");
    this.pick(COLORS.find((c) => c.id === me?.color || c.hex === me?.color)?.id ?? COLORS[Math.floor(Math.random() * COLORS.length)].id);
  }

  shown(): void {
    // Pilihan pertama dibuat sebelum layarnya punya ukuran.
    this.tiles.reveal();
    this.onColor(colorHex(this.picked));
  }

  loading(pct: number): void {
    show(this.progress, pct < 100);
    text(this.progress, `Menyiapkan jalan ${Math.round(pct)}%.`);
  }

  private pick(id: ColorId): void {
    this.picked = id;
    const who = COLORS.find((c) => c.id === id)!;
    this.tiles.set(id);
    this.headline.set(who.tokoh, who.kalimat);
    this.name.placeholder = who.tokoh;
    for (const c of COLORS) setFace(this.faces.get(c.id)!, c.hex, c.id === id ? "senang" : "biasa");
    // Tokoh 3D di sebelahnya langsung berganti.
    this.onColor(who.hex);
  }

  private setJoining(on: boolean): void {
    this.joining = on;
    show(this.codeField, on);
    text(this.swap, on ? "Main sendiri" : "Ikut teman");
    text(this.main, on ? "Ikut" : "Main");
    text(this.error, "");
  }

  private async go(): Promise<void> {
    if (this.locked) return;
    const { actions, joining } = this;
    const name = this.name.value.trim() || this.name.placeholder;
    if (name.length < NAME.min) {
      text(this.error, `Isi nama minimal ${NAME.min} huruf.`);
      this.name.focus();
      return;
    }
    const code = this.code.value;
    if (joining && code.length !== CODE_LENGTH) {
      text(this.error, `Kode teman terdiri dari ${CODE_LENGTH} huruf dan angka.`);
      this.code.focus();
      return;
    }
    this.locked = true;
    show(this.reload, false);
    const failed = await busy(this.main, "Tunggu…", this.error, async () => {
      await actions.signIn(name, this.picked);
      await (joining ? actions.joinArmada(code) : actions.createArmada());
    });
    this.locked = false;
    if (failed instanceof NetError && failed.code === "VERSION_MISMATCH") show(this.reload, true);
  }
}
