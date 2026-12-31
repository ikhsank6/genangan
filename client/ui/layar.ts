import { h, type Child } from "./dom.ts";

/** Rambu penunjuk jalan: biru, bertepi putih. Dipakai untuk judul layar dan nama jalan. */
export const rambu = (...children: Child[]): HTMLElement => h("div", { class: "rambu" }, ...children);

/** Pesan dari yang menunggu. */
export const balon = (nama: Child, isi: Child): HTMLElement => h("p", { class: "balon" }, h("b", {}, nama), h("span", {}, isi));

/** Kerangka satu layar: rambu dan papannya di kiri, ruang untuk pemandangan jalan di kanan, atau di tengah kalau layarnya tegak. */
export class Layar {
  readonly el: HTMLElement;
  readonly head: HTMLElement;
  readonly body: HTMLElement;

  /** `beside` = isi di luar papan, misalnya pilihan kendaraan. */
  constructor(className: string, title: readonly Child[], body: readonly Child[], private readonly beside: HTMLElement | null = null) {
    this.head = h("header", { class: "kepala" }, rambu(...title));
    this.body = h("section", { class: "papan" }, ...body);
    this.el = h("main", { class: `layar ${className}`, hidden: true }, h("div", { class: "tiang" }, this.head, this.body), beside);
  }

  /** Bagian yang ukurannya menentukan ruang kosong. */
  get blocks(): HTMLElement[] {
    return [this.head, this.body, ...(this.beside ? [this.beside] : [])];
  }

  /** Ruang kosong untuk adegan dalam piksel. */
  free(w: number, t: number): { x: number; y: number; w: number; h: number } {
    const at = this.el.getBoundingClientRect();
    const box = (e: HTMLElement): { left: number; right: number; top: number; bottom: number } => {
      const r = e.getBoundingClientRect();
      return { left: r.left - at.left, right: r.right - at.left, top: r.top - at.top, bottom: r.bottom - at.top };
    };
    const head = box(this.head);
    const body = box(this.body);
    const beside = this.beside && this.beside.offsetHeight > 0 ? box(this.beside) : null;
    if (body.right - body.left > w * 0.8) {
      const y = head.bottom + 4;
      return { x: 0, y, w, h: Math.max(80, Math.min(beside?.top ?? t, body.top) - y - 4) };
    }
    const x = body.right + 12;
    return { x, y: 12, w: w - x - 12, h: Math.max(80, (beside?.top ?? t - 20) - 20) };
  }
}
