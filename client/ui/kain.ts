import { h, s, type Child } from "./dom.ts";

// Semua layar menu dilukis di satu kain spanduk warung tenda yang tergantung dari tepi atas layar.

const FONT = '800 100px "Plus Jakarta Sans Variable"';
const pen = document.createElement("canvas").getContext("2d");
const WIDE = 400;

/** Lebar kata dalam em, supaya kata terpanjang pun muat di kain. */
function widthOf(word: string): number {
  if (!pen) return word.length * 0.75;
  pen.font = `${FONT}, sans-serif`;
  return pen.measureText(word).width / 100;
}

/** Huruf cat merah bertepi biru. Baris pertama melengkung seperti spanduk pecel lele, dan kaki baris terakhir terendam. */
export class Painting {
  readonly el = s("svg", { class: "lukisan", "aria-hidden": "true" });
  private lines: readonly string[] = [];

  constructor(...lines: string[]) {
    this.set(...lines);
    void document.fonts.load(FONT).then(() => this.draw(), () => undefined);
  }

  set(...lines: string[]): void {
    if (lines.join() === this.lines.join()) return;
    this.lines = lines;
    this.draw();
  }

  private draw(): void {
    const id = `lengkung-${Math.random().toString(36).slice(2, 8)}`;
    let y = 14;
    const words = this.lines.map((line, i) => {
      const word = line.toUpperCase();
      const size = Math.min(112, (WIDE - 34) / widthOf(word));
      const bend = i === 0 ? 24 : 0;
      y += size * 0.74 + bend;
      const base = y;
      y += 14;
      const layer = (cls: string): SVGElement => bend
        ? s("text", { class: cls, "font-size": size }, s("textPath", { href: `#${id}`, startOffset: "50%" }, word))
        : s("text", { class: cls, "font-size": size, x: WIDE / 2, y: base }, word);
      return { path: bend ? s("path", { id, d: `M8 ${base}Q${WIDE / 2} ${base - bend * 2} ${WIDE - 8} ${base}`, fill: "none" }) : null, back: layer("cat-tepi"), mid: layer("cat-sela"), face: layer("cat-isi"), base, size };
    });
    const foot = words[words.length - 1];
    const top = foot.base - foot.size * 0.17;
    const low = foot.base + 12;
    let wave = `M0 ${top}`;
    for (let x = 0; x < WIDE; x += 50) wave += `q12.500 -9 25 0t25 0`;
    this.el.setAttribute("viewBox", `0 0 ${WIDE} ${Math.ceil(low + 2)}`);
    this.el.replaceChildren(s("defs", {}, ...words.map((w) => w.path)), ...words.map((w) => w.back), ...words.map((w) => w.mid), ...words.map((w) => w.face),
      s("path", { class: "cat-air", d: `${wave}V${low}H0z` }), s("path", { class: "cat-riak", d: wave }));
  }
}

/** Kerangka satu layar: kain di kiri, ruang untuk adegan 3D di kanan, atau di atasnya kalau layarnya tegak. */
export class Kain {
  readonly el: HTMLElement;
  readonly head: HTMLElement;
  readonly body: HTMLElement;

  /** `beside` = isi di luar kain, misalnya pilihan kendaraan. */
  constructor(className: string, title: Child, body: readonly Child[], private readonly beside: HTMLElement | null = null) {
    this.head = h("header", { class: "kain kain-kepala" }, title);
    this.body = h("section", { class: "kain kain-badan" }, ...body);
    this.el = h("main", { class: `layar ${className}`, hidden: true }, h("div", { class: "gantungan" }, this.head, this.body), beside);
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
    if (head.right - head.left > w * 0.8) {
      const y = head.bottom + 4;
      return { x: 0, y, w, h: Math.max(80, Math.min(beside?.top ?? t, body.top) - y - 4) };
    }
    const x = body.right + 12;
    return { x, y: 12, w: w - x - 12, h: Math.max(80, (beside?.top ?? t - 20) - 20) };
  }
}
