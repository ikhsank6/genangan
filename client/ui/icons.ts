import type { TagMark } from "../contracts.ts";
import { s } from "./dom.ts";

/** Ikon status digambar sendiri supaya siluetnya berbeda walau tanpa warna. */
const PATHS: Record<Exclude<TagMark, ""> | "panah" | "bintang", string> = {
  // Aki dengan kabel putus.
  mogok: "M3 9h3V7h3v2h6V7h3v2h3v10H3z M6.5 13v2h4v-2z M13.5 13h1.3v-1.3h1.6V13h1.3v1.6h-1.3v1.3h-1.6v-1.3h-1.3z",
  // Roda separuh masuk lubang.
  terperosok: "M1 9h4.600v9.600h12.800V9H23v2.400h-3.200V21H4.200v-9.600H1z M12 6a5.200 5.200 0 1 0 0 10.400A5.200 5.200 0 0 0 12 6z M12 9.200a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
  // Pelampung.
  tolong: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z M5.6 7 7 5.6l2.6 2.6-1.4 1.4z M17 5.6 18.4 7l-2.6 2.6-1.4-1.4z M18.4 17 17 18.4l-2.6-2.6 1.4-1.4z M7 18.4 5.6 17l2.6-2.6 1.4 1.4z",
  // Perahu tengkurap di atas ombak.
  terbalik: "M2 14C4 7 8 5 12 5s8 2 10 9z M2 18c1.7-1.6 3.3-1.6 5 0s3.300 1.600 5 0 3.300-1.600 5 0 3.300 1.600 5 0v2.400c-1.700 1.600-3.300 1.600-5 0s-3.300-1.600-5 0-3.300 1.600-5 0-3.300-1.600-5 0z",
  bicara: "M3 9h4l6-5v16l-6-5H3z M16 8.500a5 5 0 0 1 0 7l1.500 1.500a7 7 0 0 0 0-10z M19 5.500a9 9 0 0 1 0 13l1.500 1.500a11 11 0 0 0 0-16z",
  panah: "M21 12 8 4l3 8-3 8z",
  bintang: "M12 1.800l3.100 6.700 7.300.9-5.400 5 1.400 7.200L12 18l-6.400 3.600L7 14.400l-5.400-5 7.300-.9z"
};
export const MARK_WORD: Record<Exclude<TagMark, "">, string> = { mogok: "mogok", terperosok: "terperosok", tolong: "butuh tolong", terbalik: "terbalik", bicara: "bicara" };

export function icon(name: keyof typeof PATHS, className = "ikon"): SVGSVGElement {
  return s("svg", { class: className, viewBox: "0 0 24 24", "aria-hidden": "true" }, s("path", { d: PATHS[name], "fill-rule": "evenodd" }));
}
