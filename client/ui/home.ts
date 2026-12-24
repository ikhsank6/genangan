import { CODE_ALPHABET, CODE_LENGTH, COLORS, colorHex, NAME } from "../../shared/config.ts";
import { NetError, type AppActions } from "../contracts.ts";
import { busy, button, h, keepKeys, show, text } from "./dom.ts";
import { Sunk } from "./water.ts";

/** Menerima kode, atau tautan undangan yang ditempel utuh. */
function cleanCode(raw: string): string {
  const link = /[?&]armada=([^&#\s]+)/i.exec(raw);
  return [...(link ? link[1] : raw).toUpperCase()].filter((c) => CODE_ALPHABET.includes(c)).join("").slice(0, CODE_LENGTH);
}

export class Home {
  readonly el: HTMLElement;
  readonly title: HTMLElement;
  readonly menu: HTMLElement;
  private readonly name = h("input", { type: "text", class: "isian", id: "nama", autocomplete: "nickname", spellcheck: "false", maxlength: NAME.max, required: true, "aria-describedby": "nama-galat" });
  private readonly nameError = h("p", { class: "galat", id: "nama-galat", role: "alert" });
  private readonly code = h("input", { type: "text", class: "isian isian-kode", id: "kode", autocomplete: "off", autocapitalize: "characters", spellcheck: "false", "aria-describedby": "kode-galat", placeholder: "K7RM2X", size: CODE_LENGTH + 2 });
  private readonly codeError = h("p", { class: "galat", id: "kode-galat", role: "alert" });
  private readonly createError = h("p", { class: "galat", role: "alert" });
  private readonly progress = h("p", { class: "bilah muat-kecil", hidden: true });
  private readonly colors: HTMLInputElement[];
  private readonly colorName = h("b", { class: "warna-nama", "aria-hidden": "true" });
  private readonly invitation: HTMLElement;
  private readonly invited: HTMLElement;
  private readonly normal: HTMLElement;
  private readonly invitedError = h("p", { class: "galat", role: "alert" });
  private readonly reload = button("Muat ulang halaman", () => location.reload(), "biasa", { hidden: true });
  private locked = false;

  constructor(private readonly actions: AppActions, openSettings: () => void, private readonly onColor: (hex: string) => void) {
    const me = actions.identity();
    this.name.value = me?.name ?? "";
    const picked = me?.color ?? COLORS[Math.floor(Math.random() * COLORS.length)].id;
    this.colors = COLORS.map((c) => h("input", { type: "radio", name: "warna", value: c.id, checked: c.id === picked || c.hex === picked }));
    if (!this.colors.some((c) => c.checked)) this.colors[0].checked = true;
    for (const c of this.colors) c.addEventListener("change", () => this.wear());

    this.code.addEventListener("input", () => {
      this.code.value = cleanCode(this.code.value);
      text(this.codeError, "");
    });
    this.name.addEventListener("input", () => text(this.nameError, ""));

    const create = button("Buat armada", () => void this.go(create, "Membuat armada…", this.createError, () => actions.createArmada()), "utama", { class: "besar" });
    const join = h("button", { type: "submit", class: "tombol tombol-gelap" }, "Masuk");
    const joinForm = h("form", { class: "bilah baris-kode", novalidate: true, onsubmit: (e: SubmitEvent) => {
      e.preventDefault();
      if (this.code.value.length !== CODE_LENGTH) {
        text(this.codeError, `Kode terdiri dari ${CODE_LENGTH} huruf dan angka.`);
        this.code.focus();
        return;
      }
      void this.go(join, "Masuk…", this.codeError, () => actions.joinArmada(this.code.value));
    } }, h("label", { for: "kode" }, "Kode teman"), this.code, join);
    this.normal = h("div", { class: "tangga" }, create, this.createError, joinForm, this.codeError);

    const enter = button("Masuk ke armada", () => void this.go(enter, "Masuk…", this.invitedError, () => actions.joinArmada(actions.invitedCode)), "utama", { class: "besar" });
    this.invited = h("div", { class: "tangga" }, enter, this.invitedError, button("Buat armada sendiri", () => this.setInvited(false), "gelap", { class: "anak" }));
    this.invitation = h("p", { class: "bilah ajakan" }, "Temanmu mengajak ke armada ", h("b", {}, actions.invitedCode));

    this.menu = h("div", { class: "menu-bilah" }, this.invitation,
      h("div", { class: "bilah baris-nama" }, h("label", { for: "nama" }, "Nama kamu"), this.name), this.nameError,
      h("fieldset", { class: "bilah baris-warna" }, h("legend", { class: "hanya-pembaca" }, "Warna jas hujan"),
        ...COLORS.map((c, i) => h("label", { class: "warna", style: `--warna:${c.hex}` }, this.colors[i], h("span", { class: "hanya-pembaca" }, c.label))), this.colorName),
      this.invited, this.normal, this.reload, button("Pengaturan", openSettings, "gelap", { class: "anak pengaturan-buka" }));
    const sunk = new Sunk("judul-bawah", "Jakarta");
    sunk.level(0.46);
    this.name.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      (this.invited.hidden ? create : enter).click();
    });

    this.title = h("header", { class: "judul-game" },
      h("h1", {}, h("span", { class: "judul-atas" }, "Banjir"), " ", sunk.el),
      h("p", { class: "bilah anak-judul" }, h("strong", {}, "Survival Armada"), h("span", {}, "untuk 2 sampai 4 orang")));
    this.el = h("main", { class: "beranda", hidden: true }, this.title, this.menu,
      h("footer", { class: "beranda-kaki" }, h("p", { class: "bilah" }, "Ini hanya permainan. Di dunia nyata, menerobos banjir berbahaya. Jangan dicoba."), this.progress));
    keepKeys(this.el);
    this.setInvited(actions.invitedCode !== "");
  }

  shown(touch: boolean): void {
    const me = this.actions.identity();
    if (me && !this.name.value) this.name.value = me.name;
    this.wear();
    // Di HP, fokus otomatis memunculkan papan ketik yang menutup setengah layar.
    if (!touch) this.name.focus();
  }

  loading(pct: number): void {
    show(this.progress, pct < 100);
    text(this.progress, `Menyiapkan jalan ${Math.round(pct)}%`);
  }

  /** Tokoh 3D di samping menu langsung ganti ponco. */
  private wear(): void {
    const id = this.colors.find((c) => c.checked)?.value ?? COLORS[0].id;
    text(this.colorName, COLORS.find((c) => c.id === id)?.label ?? "");
    this.onColor(colorHex(id));
  }

  private setInvited(on: boolean): void {
    show(this.invitation, on);
    show(this.invited, on);
    show(this.normal, !on);
  }

  private async go(btn: HTMLButtonElement, waiting: string, error: HTMLElement, run: () => Promise<void>): Promise<void> {
    if (this.locked) return;
    const name = this.name.value.trim();
    if (name.length < NAME.min || name.length > NAME.max) {
      text(this.nameError, `Isi nama ${NAME.min} sampai ${NAME.max} huruf.`);
      this.name.focus();
      return;
    }
    this.locked = true;
    show(this.reload, false);
    const failed = await busy(btn, waiting, error, async () => {
      await this.actions.signIn(name, this.colors.find((c) => c.checked)?.value ?? COLORS[0].id);
      await run();
    });
    this.locked = false;
    if (!(failed instanceof NetError)) return;
    if (failed.code === "VERSION_MISMATCH") show(this.reload, true);
    // Undangannya tidak bisa dipakai lagi, jadi pesannya dibawa ke formulir biasa dan pemain tetap punya jalan.
    if (this.invited.hidden === false && ["ROOM_FULL", "ROOM_CLOSED", "ROOM_NOT_FOUND"].includes(failed.code)) {
      this.setInvited(false);
      this.createError.textContent = `${failed.message} Kamu bisa membuat armada baru.`;
    }
  }
}
