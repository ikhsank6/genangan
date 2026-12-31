import type { HudModel } from "../contracts.ts";

const GAP_MS = 4500;
/** Satu kalimat pada saat dibutuhkan. Yang di atas didahulukan. */
const TIPS: readonly { when: (m: HudModel) => boolean; text: string }[] = [
  { when: (m) => m.soaking, text: "Airnya dalam. Pindah ke yang lebih terang" },
  { when: (m) => m.hole, text: "Pusaran air itu lubang. Hindari" },
  { when: (m) => m.ahead?.belok === true, text: "Ada jalan lain di samping. Semua jalan sampai ke tujuan" },
  { when: (m) => m.engine, text: "Ikuti nasi bungkus, di situ airnya dangkal" }
];

/** Petunjuk untuk yang baru main. Masing-masing hanya sekali sejak halaman dibuka. */
export class Petunjuk {
  private readonly told = new Set<string>();
  private free = 0;

  /** Kalimat yang perlu ditampilkan sekarang, atau null. */
  next(m: HudModel, now: number): string | null {
    // Mogok dan ombak sudah punya tulisan sendiri di dekat tombolnya.
    if (now < this.free || m.arrivedMs > 0 || m.mode !== "jalan" || m.wave) return null;
    const tip = TIPS.find((t) => !this.told.has(t.text) && t.when(m));
    if (!tip) return null;
    this.told.add(tip.text);
    this.free = now + GAP_MS;
    return tip.text;
  }
}
