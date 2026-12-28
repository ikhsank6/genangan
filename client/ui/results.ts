import { colorHex, STARS } from "../../shared/config.ts";
import type { MatchResult, ResultPlayer } from "../../shared/state.ts";
import type { AppActions, Moment } from "../contracts.ts";
import { ENDING, factFor } from "./cerita.ts";
import type { Dialogs } from "./dialog.ts";
import { attr, button, clock, h, text } from "./dom.ts";
import { icon } from "./icons.ts";
import { Kain, Painting } from "./kain.ts";
import { faceImage, setFace } from "./portraits.ts";

/** "12 menit 22 detik" */
function spoken(ms: number): string {
  const t = Math.round(ms / 1000);
  return [t >= 60 && `${Math.floor(t / 60)} menit`, t % 60 > 0 && `${t % 60} detik`].filter(Boolean).join(" ") || "0 detik";
}
/** Kapan tiba, atau sampai di mana, lalu apa saja yang dikerjakan. */
function summary(p: ResultPlayer): string {
  return [
    p.arrivedMs > 0 ? `tiba ${clock(p.arrivedMs)}` : `sampai meter ${Math.round(p.reached).toLocaleString("id-ID")}`,
    p.items > 0 && `${p.items} titipan`,
    p.helped > 0 && `menolong ${p.helped} kali`
  ].filter(Boolean).join(", ");
}

/** Layar hasil, di kain yang sama dengan layar depan. */
export class Results {
  readonly screen: Kain;
  private readonly title = new Painting("Sampai!");
  private readonly heading = h("h1", { tabindex: "-1" }, this.title.el);
  private readonly line = h("p", { class: "akhir" });
  private readonly stars = h("ul", { class: "bintang" });
  private readonly tally = h("dl", { class: "hitungan" });
  private readonly crew = h("ul", { class: "regu-hasil", "aria-label": "Yang ikut" });
  private readonly story = h("div", { class: "kisah" });
  private readonly again: HTMLButtonElement;

  constructor(actions: AppActions, dialogs: Dialogs, leave: () => void) {
    const events = dialogs.make({ title: "Kejadian tadi" }, this.story);
    const replay = (btn: HTMLButtonElement, go: boolean): void => {
      attr(btn, "aria-busy", "true");
      actions.again(go);
      // Kalau servernya tidak menjawab, tombolnya bisa ditekan lagi.
      setTimeout(() => attr(btn, "aria-busy", null), 4000);
    };
    this.again = button("Main lagi", () => replay(this.again, true), "utama", { class: "tombol-besar" });
    const change = button("Ganti kendaraan", () => replay(change, false));
    this.screen = new Kain("hasil", this.heading, [this.line, this.stars, this.tally, this.crew, this.again,
      h("div", { class: "kecil" }, change, button("Kejadian", () => events.open()), button("Keluar", leave, "biasa", { "aria-label": "Keluar dari armada" }))]);
  }

  focus(): void {
    this.heading.focus({ preventScroll: true });
  }

  show(r: MatchResult, moments: readonly Moment[], myId: string): void {
    const [word, line] = ENDING[r.outcome];
    this.title.set(word);
    attr(this.heading, "aria-label", word);
    text(this.line, line);
    this.stars.replaceChildren(...["sampai", ...STARS.map((part) => `${Math.round(part * 100)}% titipan`)].map((label, i) => {
      const got = i < r.stars;
      return h("li", { class: got && "dapat" }, icon("bintang"), h("span", {}, h("span", { class: "hanya-pembaca" }, got ? "Didapat: " : "Belum: "), label));
    }));
    this.tally.replaceChildren(...([["Waktu", spoken(r.durationMs)], ["Titipan", `${r.score} dari ${r.total}`], ["Nilai", r.points.toLocaleString("id-ID")]] as const)
      .map(([label, value]) => h("div", {}, h("dt", {}, label), h("dd", {}, value))));
    // Sendirian, semua isinya sudah ada di atas.
    this.crew.replaceChildren(...(r.players.length < 2 ? [] : r.players).map((p) => {
      const color = p.color.startsWith("#") ? p.color : colorHex(p.color);
      const face = faceImage();
      setFace(face, color, p.arrivedMs > 0 ? "senang" : "capek");
      return h("li", { style: `--warna:${color}` }, h("span", { class: "wajah" }, face), h("b", {}, p.id === myId ? `${p.name} (kamu)` : p.name), h("span", {}, summary(p)));
    }));
    this.story.replaceChildren(
      moments.length ? h("ol", {}, ...moments.map((m) => h("li", {}, h("b", {}, clock(m.atMs)), h("span", {}, m.text)))) : h("p", {}, "Tidak ada kejadian besar di perjalanan ini."),
      h("h3", {}, "Cerita warga"), h("p", {}, factFor(r.runId)));
    attr(this.again, "aria-busy", null);
  }
}
