import type { TagMark } from "../contracts.ts";
import { s } from "./dom.ts";

/** Ikon status digambar sendiri supaya siluetnya berbeda walau tanpa warna. */
const PATHS: Record<Exclude<TagMark, ""> | "panah" | "lurus" | "bintang" | "peta" | "menu" | "bisu" | "jeda" | "rem" | "nyala", string> = {
  // Aki dengan kabel putus.
  mogok: "M3 9h3V7h3v2h6V7h3v2h3v10H3z M6.5 13v2h4v-2z M13.5 13h1.3v-1.3h1.6V13h1.3v1.6h-1.3v1.3h-1.6v-1.3h-1.3z",
  // Roda separuh masuk lubang.
  nyangkut: "M1 9h4.600v9.600h12.800V9H23v2.400h-3.200V21H4.200v-9.600H1z M12 6a5.200 5.200 0 1 0 0 10.400A5.200 5.200 0 0 0 12 6z M12 9.200a2 2 0 1 1 0 4 2 2 0 0 1 0-4z",
  // Bendera di garis akhir.
  sampai: "M5 2h2.400v1.500L20 7.500 7.400 12.500V22H5z",
  bicara: "M3 9h4l6-5v16l-6-5H3z M16 8.500a5 5 0 0 1 0 7l1.500 1.500a7 7 0 0 0 0-10z M19 5.500a9 9 0 0 1 0 13l1.500 1.500a11 11 0 0 0 0-16z",
  bisu: "M3 9h4l6-5v16l-6-5H3z M15.500 9l1.500-1.500 2.500 2.500L22 7.500 23.500 9 21 11.500l2.500 2.500-1.500 1.500-2.500-2.500L17 15.500 15.500 14l2.500-2.500z",
  jeda: "M6 4h4.500v16H6z M13.500 4H18v16h-4.500z",
  // Lampu rem di dasbor: tanda seru di dalam lingkaran, diapit dua kampas.
  rem: "M12 4.500a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15z M12 6.700a5.300 5.300 0 1 1 0 10.600 5.300 5.300 0 0 1 0-10.600z M10.900 8.300h2.200v4.700h-2.200z M10.900 14h2.200v2h-2.200z M4.300 4.600 5.900 6a8.800 8.800 0 0 0 0 12l-1.600 1.400a11 11 0 0 1 0-14.800z M19.700 4.600 18.100 6a8.800 8.800 0 0 1 0 12l1.600 1.400a11 11 0 0 0 0-14.800z",
  // Tombol starter.
  nyala: "M10.700 2.500h2.600v9.500h-2.600z M7.400 5.300 8.900 7.500a6.200 6.200 0 1 0 6.200 0l1.500-2.200a8.900 8.900 0 1 1-9.200 0z",
  // Kertas peta yang dilipat tiga.
  peta: "M9 3l6 2.500L21 3v15.500L15 21l-6-2.500L3 21V5.500z M8.200 6.200v10.300h1.600V6.200z M14.200 7.700V18h1.600V7.700z",
  menu: "M3 5h18v3H3z M3 10.500h18v3H3z M3 16h18v3H3z",
  // Panah lurus di rambu penunjuk jalan.
  lurus: "M12 1.500 20 10h-5v12.500H9V10H4z",
  panah: "M21 12 8 4l3 8-3 8z",
  bintang: "M12 1.800l3.100 6.700 7.300.9-5.400 5 1.400 7.200L12 18l-6.400 3.600L7 14.400l-5.400-5 7.300-.9z"
};
export const MARK_WORD: Record<Exclude<TagMark, "">, string> = { mogok: "mogok", nyangkut: "nyangkut", sampai: "sampai", bicara: "bicara" };

export function icon(name: keyof typeof PATHS, className = "ikon"): SVGSVGElement {
  return s("svg", { class: className, viewBox: "0 0 24 24", "aria-hidden": "true" }, s("path", { d: PATHS[name], "fill-rule": "evenodd" }));
}
