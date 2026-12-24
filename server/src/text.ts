import { CHAT, NAME } from "../../shared/config.ts";

const BAD = [
  "anjing", "anjeng", "bangsat", "babi", "kontol", "memek", "ngentot", "entot", "jancok", "jancuk", "goblok", "tolol", "pepek", "perek",
  "lonte", "asu", "bajingan", "kampret", "fuck", "shit", "bitch", "cunt", "nigger", "nigga", "faggot", "dick", "pussy", "whore", "slut"
];
const SWAP: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i" };
const plain = (w: string): string =>
  [...w.toLowerCase().normalize("NFKD")].map((c) => SWAP[c] ?? c).filter((c) => /[a-z]/.test(c)).join("").replace(/(.)\1+/g, "$1");
const BAD_PLAIN = new Set(BAD.map(plain));

/** Kata pendek dicocokkan utuh supaya "kasur" atau "asuransi" tidak ikut tersamarkan. */
const isBad = (word: string): boolean => {
  const p = plain(word);
  if (BAD_PLAIN.has(p)) return true;
  for (const b of BAD_PLAIN) if (b.length >= 5 && p.includes(b)) return true;
  return false;
};
export const hasProfanity = (text: string): boolean => text.split(/\s+/).some(isBad) || isBad(text.replace(/\s+/g, ""));

/** Membuang karakter kontrol dan pengubah arah tulisan, lalu merapikan spasi. */
const tidy = (text: string): string => text.normalize("NFC").replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}]/gu, " ").replace(/\s+/g, " ").trim();

export type NameCheck = { ok: true; name: string } | { ok: false; message: string };
export function checkName(raw: string, what = "Nama"): NameCheck {
  const name = tidy(raw);
  const n = [...name].length;
  if (n < NAME.min || n > NAME.max) return { ok: false, message: `${what} harus ${NAME.min} sampai ${NAME.max} karakter` };
  if (!/[\p{L}\p{N}]/u.test(name)) return { ok: false, message: `${what} harus berisi huruf atau angka` };
  if (hasProfanity(name)) return { ok: false, message: `${what} itu tidak bisa dipakai, pilih yang lain` };
  return { ok: true, name };
}

export function cleanChat(raw: string): string {
  const text = [...tidy(raw)].slice(0, CHAT.maxLength).join("");
  return text.split(" ").map((w) => (isBad(w) ? "*".repeat([...w].length) : w)).join(" ");
}
