import { CHAT } from "../../shared/config.ts";
import { button, cls, h, keepKeys, ponco, show, text } from "./dom.ts";

const KEEP = 40;
const FRESH_MS = 9000;

/** Obrolan teks. Pesan baru tampil sebentar, seluruh riwayat tampil saat kolomnya terbuka. */
export class Chat {
  readonly el: HTMLElement;
  private readonly log = h("ol", { class: "obrolan-daftar", role: "log", "aria-live": "polite", "aria-label": "Pesan armada" });
  private readonly empty = h("p", { class: "obrolan-kosong" }, "Belum ada pesan.");
  private readonly input = h("input", { type: "text", id: "pesan", name: "pesan", class: "isian", maxlength: CHAT.maxLength, autocomplete: "off", enterkeyhint: "send", "aria-label": "Pesan untuk armada", placeholder: "Tulis pesan" });
  private readonly left = h("span", { class: "obrolan-sisa", "aria-live": "polite" });
  private readonly form: HTMLFormElement;
  private typed = false;
  isOpen = false;

  constructor(send: (text: string) => void, private readonly onChange: () => void) {
    this.form = h("form", { class: "obrolan-tulis", hidden: true, onsubmit: (e: SubmitEvent) => {
      e.preventDefault();
      const value = this.input.value.trim();
      // Enter yang membuka obrolan juga sampai ke kolom ini. Tanpa pemeriksaan ini kolomnya langsung tertutup lagi.
      if (!value && !this.typed) return;
      if (value) send(value);
      this.close();
    } }, this.input, h("button", { type: "submit", class: "tombol tombol-biasa" }, "Kirim"), button("Tutup", () => this.close(), "teks"), this.left);
    this.input.addEventListener("input", () => {
      const rest = CHAT.maxLength - this.input.value.length;
      text(this.left, rest <= 30 ? `Sisa ${rest} huruf` : "");
    });
    this.input.addEventListener("keydown", () => { this.typed = true; });
    keepKeys(this.form);
    this.el = h("section", { class: "obrolan", "aria-label": "Obrolan" }, this.empty, this.log, this.form);
    show(this.empty, false);
  }

  add(name: string, color: string, message: string): void {
    const li = h("li", {}, ponco(color), h("b", {}, name), " ", h("span", {}, message));
    this.log.append(li);
    while (this.log.childElementCount > KEEP) this.log.firstElementChild!.remove();
    this.log.scrollTop = this.log.scrollHeight;
    show(this.empty, false);
    setTimeout(() => li.classList.add("lama"), FRESH_MS);
  }

  open(): void {
    if (this.isOpen) return;
    this.isOpen = true;
    this.typed = false;
    show(this.form, true);
    show(this.empty, this.log.childElementCount === 0);
    cls(this.el, "terbuka", true);
    this.onChange();
    this.log.scrollTop = this.log.scrollHeight;
    this.input.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.input.value = "";
    text(this.left, "");
    this.input.blur();
    show(this.form, false);
    show(this.empty, false);
    cls(this.el, "terbuka", false);
    this.onChange();
  }

  clear(): void {
    this.close();
    this.log.replaceChildren();
  }
}
