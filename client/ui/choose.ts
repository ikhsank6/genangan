import { cls, h, show, style, text, type Child } from "./dom.ts";

// Susunan tunggal semua layar menu: kata kecil, nama raksasa, satu kalimat, strip nilai, petak pilihan, tombol kuning.

const calm = matchMedia("(prefers-reduced-motion: reduce)");
const pen = document.createElement("canvas").getContext("2d");
const FONT = '800 100px "Plus Jakarta Sans Variable"';

/** Lebar kata dalam em, supaya nama terpanjang pun tidak terpotong. Rapat hurufnya sama dengan .raksasa di CSS. */
function widthOf(word: string): number {
  if (!pen) return word.length * 0.75;
  pen.font = `${FONT}, sans-serif`;
  return pen.measureText(word.toUpperCase()).width / 100 - word.length * 0.03 + 0.2;
}

export class Headline {
  readonly el: HTMLElement;
  private readonly ask: HTMLElement;
  private readonly name = h("h2", { class: "raksasa", tabindex: "-1" });
  private readonly line = h("p", { class: "kalimat" });
  private word = "";

  /** `beside` = isi kecil di sebelah nama, misalnya rupa kendaraan. */
  constructor(ask: string, beside?: Child) {
    this.ask = h("p", { class: "perintah" }, ask);
    this.el = h("header", { class: "judul", "aria-live": "polite" }, this.ask, h("div", { class: "judul-nama" }, this.name, beside), this.line);
    void document.fonts.load(FONT).then(() => this.fit(), () => undefined);
  }

  set(name: string, line: string): void {
    text(this.line, line);
    if (name === this.word) return;
    const first = this.word === "";
    this.word = name;
    text(this.name, name);
    this.fit();
    if (!first && !calm.matches) this.name.animate([{ transform: "skewX(-10deg) scale(1.14)" }, { transform: "skewX(-10deg) scale(1)" }], { duration: 160, easing: "cubic-bezier(.2, .8, .3, 1)" });
  }

  /** Kata kecil di atas nama. */
  asks(ask: string): void {
    text(this.ask, ask);
    show(this.ask, ask !== "");
  }
  focus(): void {
    this.name.focus();
  }

  private fit(): void {
    if (this.word) style(this.name, "--em", widthOf(this.word).toFixed(2));
  }
}

const PIPS = 10;
export interface Stat { label: string; value: string; unit: string; /** 0..1 dari yang tertinggi. */ part: number; best: boolean }

/** Satu bilah berisi beberapa nilai: kata, angka aslinya, dan 10 ruas. */
export class StatStrip {
  readonly el: HTMLElement;
  private readonly cells: { el: HTMLElement; value: HTMLElement; unit: HTMLElement; pips: HTMLElement }[];

  constructor(labels: readonly string[]) {
    this.cells = labels.map((label) => {
      const value = h("b", {});
      const unit = h("small", {});
      const pips = h("i", { class: "ruas" });
      return { el: h("div", { class: "nilai" }, h("dt", {}, label), h("dd", {}, value, " ", unit), pips), value, unit, pips };
    });
    this.el = h("dl", { class: "strip" }, ...this.cells.map((c) => c.el));
  }

  set(stats: readonly Omit<Stat, "label">[]): void {
    show(this.el, stats.length > 0);
    stats.forEach((s, i) => {
      const c = this.cells[i];
      text(c.value, s.value);
      text(c.unit, s.unit);
      style(c.pips, "--isi", String(Math.min(PIPS, Math.max(1, Math.round(s.part * PIPS)))));
      cls(c.el, "terbaik", s.best);
    });
  }
}

export interface Tile<T extends string> { id: T; label: string; picture: HTMLElement; color?: string }

/** Petak miring yang bekerja seperti radio: panah berpindah dan langsung memilih, Enter lanjut ke tombol berikutnya. */
export class Tiles<T extends string> {
  readonly el: HTMLElement;
  private readonly inputs = new Map<T, HTMLInputElement>();

  constructor(legend: string, group: string, tiles: readonly Tile<T>[], onPick: (id: T) => void, onEnter: () => void) {
    this.el = h("fieldset", { class: "petak-baris", onkeydown: (e: KeyboardEvent) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      onEnter();
    } }, h("legend", { class: "hanya-pembaca" }, legend), ...tiles.map((t) => {
      const input = h("input", { type: "radio", name: group, value: t.id, onchange: () => { this.reveal(input); onPick(t.id); } });
      this.inputs.set(t.id, input);
      return h("label", { class: "petak", style: t.color && `--warna:${t.color}` }, input, h("span", { class: "petak-gambar" }, t.picture), h("b", {}, t.label));
    }));
  }

  set(id: T): void {
    for (const [key, input] of this.inputs) {
      if (key === id && !input.checked) this.reveal(input);
      input.checked = key === id;
    }
  }

  /** Di layar tegak petaknya digeser ke samping, jadi yang terpilih dibawa ke dalam layar. */
  reveal(input = [...this.inputs.values()].find((x) => x.checked)): void {
    if (!input) return;
    const tile = input.parentElement!;
    const over = tile.offsetLeft + tile.offsetWidth - this.el.clientWidth + 24;
    this.el.scrollLeft = Math.max(Math.min(this.el.scrollLeft, tile.offsetLeft - 24), over);
  }
}

/** Petak kecil tanpa kata, untuk pilihan yang hanya mengubah rupa. */
export function smallTiles(legend: string, group: string, tiles: readonly { id: number; label: string; picture: HTMLElement }[], onPick: (id: number) => void): Node[] {
  return [h("legend", { class: "hanya-pembaca" }, legend), ...tiles.map((t) => h("label", { class: "petak petak-kecil", title: t.label },
    h("input", { type: "radio", name: group, value: t.id, onchange: () => onPick(t.id) }), h("span", { class: "petak-gambar" }, t.picture), h("span", { class: "hanya-pembaca" }, t.label)))];
}

/** Kerangka satu layar: nama game di kiri atas, tombol kecil di kanan atas, dan satu kolom isi. */
export class ChooseScreen {
  readonly el: HTMLElement;
  readonly corner: HTMLElement;
  readonly column: HTMLElement;

  constructor(className: string, corner: readonly Child[], column: readonly Child[]) {
    this.corner = h("nav", { class: "pojok", "aria-label": "Menu" }, ...corner);
    this.column = h("section", { class: "kolom" }, ...column);
    this.el = h("main", { class: `layar ${className}`, hidden: true }, h("h1", { class: "nama-game" }, "Banjir Jakarta"), this.corner, this.column);
  }

  /** Ruang kosong untuk tokoh 3D dalam piksel: di kanan kolom, atau di atasnya kalau layarnya tegak. */
  free(w: number, t: number): { x: number; y: number; w: number; h: number } {
    const { column } = this;
    const y = this.corner.offsetTop + this.corner.offsetHeight + 8;
    if (column.offsetWidth > w * 0.8) return { x: 0, y, w, h: Math.max(80, column.offsetTop - y) };
    const x = column.offsetLeft + column.offsetWidth;
    return { x, y, w: w - x - 12, h: t - y - 14 };
  }
}
