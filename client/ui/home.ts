import { CODE_ALPHABET, CODE_LENGTH, COLORS, NAME, VEHICLES, VEHICLE_TYPES } from "../../shared/config.ts";
import { NetError, type AppActions } from "../contracts.ts";
import { busy, button, h, kain, keepKeys, ponco, show, text } from "./dom.ts";
import { portrait } from "./portraits.ts";

/** Menerima kode, atau tautan undangan yang ditempel utuh. */
function cleanCode(raw: string): string {
  const link = /[?&]armada=([^&#\s]+)/i.exec(raw);
  return [...(link ? link[1] : raw).toUpperCase()].filter((c) => CODE_ALPHABET.includes(c)).join("").slice(0, CODE_LENGTH);
}

export class Home {
  readonly el: HTMLElement;
  private readonly name = h("input", { type: "text", class: "isian", id: "nama", autocomplete: "nickname", spellcheck: "false", maxlength: NAME.max, required: true, "aria-describedby": "nama-galat" });
  private readonly nameError = h("p", { class: "galat", id: "nama-galat", role: "alert" });
  private readonly code = h("input", { type: "text", class: "isian isian-kode", id: "kode", autocomplete: "off", autocapitalize: "characters", spellcheck: "false", "aria-describedby": "kode-galat", placeholder: "K7RM2X" });
  private readonly codeError = h("p", { class: "galat", id: "kode-galat", role: "alert" });
  private readonly createError = h("p", { class: "galat", role: "alert" });
  private readonly progress = h("p", { class: "muat-kecil", hidden: true });
  private readonly colors: HTMLInputElement[];
  private readonly invited: HTMLElement;
  private readonly normal: HTMLElement;
  private readonly invitedError = h("p", { class: "galat", role: "alert" });
  private readonly reload = button("Muat ulang halaman", () => location.reload(), "biasa", { hidden: true });
  private locked = false;

  constructor(private readonly actions: AppActions, openSettings: () => void) {
    const me = actions.identity();
    this.name.value = me?.name ?? "";
    const picked = me?.color ?? COLORS[Math.floor(Math.random() * COLORS.length)].id;
    this.colors = COLORS.map((c) => h("input", { type: "radio", name: "warna", value: c.id, checked: c.id === picked || c.hex === picked }));
    if (!this.colors.some((c) => c.checked)) this.colors[0].checked = true;

    this.code.addEventListener("input", () => {
      this.code.value = cleanCode(this.code.value);
      text(this.codeError, "");
    });
    this.name.addEventListener("input", () => text(this.nameError, ""));

    const create = button("Buat armada", () => void this.go(create, "Membuat armada…", this.createError, () => actions.createArmada()), "utama");
    const join = h("button", { type: "submit", class: "tombol tombol-biasa" }, "Masuk");
    const joinForm = h("form", { class: "kode-baris", novalidate: true, onsubmit: (e: SubmitEvent) => {
      e.preventDefault();
      if (this.code.value.length !== CODE_LENGTH) {
        text(this.codeError, `Kode terdiri dari ${CODE_LENGTH} huruf dan angka.`);
        this.code.focus();
        return;
      }
      void this.go(join, "Masuk…", this.codeError, () => actions.joinArmada(this.code.value));
    } }, h("label", { for: "kode" }, "Punya kode dari teman?"), this.code, join, this.codeError);
    this.normal = h("div", { class: "masuk" }, create, this.createError, joinForm);

    const enter = button("Masuk ke armada", () => void this.go(enter, "Masuk…", this.invitedError, () => actions.joinArmada(actions.invitedCode)), "utama");
    this.invited = h("div", { class: "masuk" },
      h("p", {}, "Temanmu mengajak ke armada ", h("b", { class: "kode-kecil" }, actions.invitedCode), "."),
      enter, this.invitedError, button("Buat armada sendiri", () => this.setInvited(false), "teks"));

    const form = h("div", { class: "beranda-isian" },
      h("label", { for: "nama" }, "Nama kamu"), this.name, this.nameError,
      h("fieldset", { class: "warna" }, h("legend", {}, "Warna jas hujan"),
        h("div", { class: "warna-baris" }, ...COLORS.map((c, i) => h("label", {}, this.colors[i], ponco(c.hex), h("span", {}, c.label))))),
      this.invited, this.normal, this.reload);
    this.name.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      (this.invited.hidden ? create : enter).click();
    });

    const menu = h("section", { class: "sedia", "aria-labelledby": "sedia" }, h("h2", { id: "sedia" }, "Sedia:"),
      h("ul", {}, ...VEHICLE_TYPES.map((t) => h("li", {}, portrait(t, 0), h("h3", {}, VEHICLES[t].label), h("p", {}, `${VEHICLES[t].strength}. ${VEHICLES[t].weakness}.`)))));

    this.el = h("main", { class: "beranda", hidden: true },
      kain({ class: "kain-beranda" },
        h("header", { class: "beranda-kepala" }, h("h1", { class: "judul" }, "Banjir Jakarta"), h("p", { class: "anak-judul" }, "Survival Armada"),
          h("p", { class: "ajakan" }, "Bawa armada kecil menembus banjir sampai ke flyover. Untuk 2 sampai 4 orang.")),
        h("div", { class: "beranda-badan" }, form, menu),
        h("footer", { class: "beranda-kaki" }, h("p", {}, "Ini hanya permainan. Di dunia nyata, menerobos banjir berbahaya. Jangan dicoba."), this.progress, button("Pengaturan", openSettings, "teks"))));
    keepKeys(this.el);
    this.setInvited(actions.invitedCode !== "");
  }

  shown(touch: boolean): void {
    const me = this.actions.identity();
    if (me && !this.name.value) this.name.value = me.name;
    // Di HP, fokus otomatis memunculkan papan ketik yang menutup setengah layar.
    if (!touch) this.name.focus();
  }

  loading(pct: number): void {
    show(this.progress, pct < 100);
    text(this.progress, `Menyiapkan jalan ${Math.round(pct)}%`);
  }

  private setInvited(on: boolean): void {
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
