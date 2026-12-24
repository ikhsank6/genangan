import { colorHex } from "../../shared/config.ts";

export type Child = Node | string | null | undefined | false;
type Value = string | number | boolean | null | undefined | ((e: never) => void);
export type Props = Record<string, Value>;

function apply(el: Element, props: Props): void {
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (typeof value === "function") el.addEventListener(key.slice(2).toLowerCase(), value as unknown as EventListener);
    else if (key === "value" || key === "checked") Object.assign(el, { [key]: value });
    else el.setAttribute(key, value === true ? "" : String(value));
  }
}

/** Membuat elemen. Teks selalu masuk sebagai simpul teks, tidak pernah sebagai HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  apply(el, props);
  add(el, children);
  return el;
}
export function s<K extends keyof SVGElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  apply(el, props);
  add(el, children);
  return el;
}
function add(el: Element, children: Child[]): void {
  for (const c of children) if (c) el.append(c);
}

const last = new WeakMap<Element, Map<string, string>>();
function changed(el: Element, key: string, value: string): boolean {
  let m = last.get(el);
  if (!m) last.set(el, (m = new Map()));
  if (m.get(key) === value) return false;
  m.set(key, value);
  return true;
}
/** Penyetel yang hanya menyentuh DOM saat nilainya berubah. */
export function text(el: Element, value: string): void {
  if (changed(el, "text", value)) el.textContent = value;
}
export function attr(el: Element, name: string, value: string | null): void {
  if (!changed(el, `@${name}`, value ?? "\0")) return;
  if (value === null) el.removeAttribute(name);
  else el.setAttribute(name, value);
}
export function cls(el: Element, name: string, on: boolean): void {
  if (changed(el, `.${name}`, on ? "1" : "")) el.classList.toggle(name, on);
}
export function style(el: HTMLElement | SVGElement, name: string, value: string): void {
  if (changed(el, `:${name}`, value)) el.style.setProperty(name, value);
}
export function show(el: HTMLElement | SVGElement, on: boolean): void {
  attr(el, "hidden", on ? null : "");
}

export const metres = (v: number): string => `${v.toFixed(2).replace(".", ",")} m`;
export function clock(ms: number): string {
  const t = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** Menahan ketukan papan ketik supaya tidak ikut menggerakkan karakter. */
export function keepKeys(el: HTMLElement, allow: (e: KeyboardEvent) => boolean = () => false): void {
  for (const type of ["keydown", "keyup"] as const) el.addEventListener(type, (e) => { if (!allow(e)) e.stopPropagation(); });
}

export function button(label: string, onClick: (e: MouseEvent) => void, kind: "utama" | "biasa" | "bahaya" | "teks" | "gelap" = "biasa", props: Props = {}): HTMLButtonElement {
  return h("button", { type: "button", ...props, class: `tombol tombol-${kind} ${typeof props.class === "string" ? props.class : ""}`.trim(), onclick: onClick }, label);
}

/** Menjalankan aksi async pada tombol: dikunci selama berjalan, galat ditulis di dekatnya. */
export async function busy(btn: HTMLButtonElement, waiting: string, error: HTMLElement, run: () => Promise<void>): Promise<unknown> {
  if (btn.getAttribute("aria-busy") === "true") return null;
  const label = btn.textContent ?? "";
  btn.setAttribute("aria-busy", "true");
  btn.textContent = waiting;
  error.textContent = "";
  try {
    await run();
    return null;
  } catch (e) {
    error.textContent = e instanceof Error && e.message ? e.message : "Gagal. Coba lagi.";
    return e;
  } finally {
    btn.removeAttribute("aria-busy");
    btn.textContent = label;
  }
}

/** Kain spanduk dengan lendutan, lipatan, garis cat, dan tali di sudutnya. Digambar ulang saat ukurannya berubah. */
export function kain(props: Props, ...children: Child[]): HTMLElement {
  const dasar = s("path", { class: "kain-dasar" });
  const lipat = s("path", { class: "kain-lipat" });
  const garis = s("path", { class: "kain-garis" });
  const alas = s("svg", { class: "kain-alas", "aria-hidden": "true" }, dasar, lipat, garis);
  const el = h("section", { ...props, class: `kain ${typeof props.class === "string" ? props.class : ""}`.trim() },
    h("span", { class: "tali tali-kiri", "aria-hidden": "true" }), h("span", { class: "tali tali-kanan", "aria-hidden": "true" }), alas,
    h("div", { class: "kain-isi" }, ...children));
  new ResizeObserver(() => {
    const w = el.clientWidth;
    const t = el.clientHeight;
    if (!w || !t) return;
    alas.setAttribute("viewBox", `0 0 ${w} ${t}`);
    // Titik kendali kurva dua kali lendutannya: tengah kain turun 12 px di atas dan 16 px di bawah.
    dasar.setAttribute("d", `M0 0 Q${w / 2} 24 ${w} 0 L${w - 5} ${t - 16} Q${w / 2} ${t + 16} 5 ${t - 16} Z`);
    garis.setAttribute("d", `M10 12 Q${w / 2} 35 ${w - 10} 12 M14 ${t - 27} Q${w / 2} ${t + 4} ${w - 14} ${t - 27}`);
    const n = Math.max(1, Math.round(w / 230) - 1);
    lipat.setAttribute("d", Array.from({ length: n }, (_, i) => `M${((i + 1) * w) / (n + 1)} 20 V${t - 14}`).join(" "));
  }).observe(el);
  return el;
}

/** Jas hujan pemain. Warnanya data identitas, jadi selalu ditemani nama. */
export function ponco(color: string, className = "ponco"): SVGSVGElement {
  return s("svg", { class: className, viewBox: "0 0 24 24", "aria-hidden": "true" },
    s("path", { class: "ponco-kain", fill: hex(color), d: "M12 1.500c-3.200 0-5 2.400-5 5.300 0 1 .2 1.900.6 2.700C4.600 11.600 2.800 16 2 21.500h20c-.8-5.500-2.600-9.900-5.600-12 .4-.8.6-1.700.6-2.700 0-2.900-1.800-5.300-5-5.300z" }),
    s("path", { class: "ponco-wajah", d: "M12 4.200c-1.700 0-2.700 1.200-2.700 2.800S10.400 10 12 10s2.700-1.400 2.700-3S13.700 4.200 12 4.200z" }));
}
export function tint(icon: SVGSVGElement, color: string): void {
  attr(icon.firstElementChild!, "fill", hex(color));
}
/** Warna bisa datang sebagai hex atau id dari COLORS. */
const hex = (color: string): string => (color.startsWith("#") ? color : colorHex(color));
