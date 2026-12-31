import { COLORS } from "../../shared/config.ts";
import type { Expression } from "../contracts.ts";
import lembar from "../gambar/wajah.webp?url";
import { h, style } from "./dom.ts";

/** Satu gambar berisi semua wajah: kolomnya urutan COLORS, barisnya ekspresi. */
const MOODS: readonly Expression[] = ["biasa", "panik", "senang", "capek"];

export const faceImage = (): HTMLElement => h("i", { class: "wajah-gambar", style: `background-image:url("${lembar}");background-size:${COLORS.length * 100}% ${MOODS.length * 100}%` });

export function setFace(el: HTMLElement, color: string, mood: Expression): void {
  const col = Math.max(0, COLORS.findIndex((c) => c.hex === color || c.id === color));
  style(el, "background-position", `${(col / (COLORS.length - 1)) * 100}% ${(MOODS.indexOf(mood) / (MOODS.length - 1)) * 100}%`);
}
