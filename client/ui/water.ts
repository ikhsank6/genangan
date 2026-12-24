import { h, style, text } from "./dom.ts";

// Garis air: potongan bergelombang yang tingginya diatur lewat --muka (jarak dari tepi atas elemen).
// Bentuknya ditulis sebagai clip-path, 12 gambar per putaran, supaya terasa digambar tangan dan ringan.
const POINTS = 30;
const WAVES = 3;
const FRAMES = 12;
const at = (i: number, frame: number, lift = 0): string => {
  const y = Math.sin(2 * Math.PI * ((i / POINTS) * WAVES + frame / FRAMES)) * 2.6 + lift;
  return `${(-6 + (112 * i) / POINTS).toFixed(1)}% calc(var(--muka) + var(--riak, 1) * ${y.toFixed(2)}px)`;
};
const edge = (frame: number, lift = 0): string[] => Array.from({ length: POINTS + 1 }, (_, i) => at(i, frame, lift));
const SHAPES: Record<string, (frame: number) => string> = {
  "muka-bawah": (f) => [...edge(f), "106% 130%", "-6% 130%"].join(","),
  "muka-atas": (f) => [...edge(f), "106% -60%", "-6% -60%"].join(","),
  "muka-garis": (f) => [...edge(f, -1.4), ...edge(f, 1.4).reverse()].join(",")
};

const sheet = new CSSStyleSheet();
sheet.replaceSync(Object.entries(SHAPES).map(([name, shape]) => {
  const frames = Array.from({ length: FRAMES }, (_, f) => `${((f / FRAMES) * 100).toFixed(2)}%{clip-path:polygon(${shape(f)})}`).join("");
  return `@keyframes ${name}{${frames}}.${name}{clip-path:polygon(${shape(0)});animation:${name} 3s step-end infinite}`;
}).join(""));
document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

/** Teks yang bagian bawahnya terendam. Tingkat 0 = kering, 1 = seluruhnya terendam. */
export class Sunk {
  readonly el: HTMLElement;
  private readonly dry = h("span", {});
  private readonly wet = h("span", {});

  constructor(className: string, value = "") {
    this.el = h("span", { class: `rendam ${className}` }, h("span", { class: "kering muka-atas" }, this.dry), h("span", { class: "basah muka-bawah", "aria-hidden": "true" }, this.wet), h("span", { class: "muka-garis", "aria-hidden": "true" }));
    this.text(value);
    this.level(0);
  }
  text(value: string): void {
    text(this.dry, value);
    text(this.wet, value);
  }
  level(v: number): void {
    style(this.el, "--muka", `${((1 - Math.min(1, Math.max(0, v))) * 100).toFixed(1)}%`);
  }
}
