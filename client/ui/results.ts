import { colorHex, JAM } from "../../shared/config.ts";
import { clockAt } from "../../shared/score.ts";
import type { MatchResult, ResultPlayer } from "../../shared/state.ts";
import type { AppActions, Moment } from "../contracts.ts";
import { ENDING, EVACUATED, factFor, penungguOf } from "./cerita.ts";
import type { Dialogs } from "./dialog.ts";
import { attr, button, h, show, text } from "./dom.ts";
import { icon } from "./icons.ts";
import { balon, Layar } from "./layar.ts";
import { faceImage, setFace } from "./portraits.ts";

const angka = (n: number): string => n.toLocaleString("id-ID");
/** "1 menit 22 detik" */
function spoken(ms: number): string {
  const t = Math.max(1, Math.round(ms / 1000));
  return [t >= 60 && `${Math.floor(t / 60)} menit`, t % 60 > 0 && `${t % 60} detik`].filter(Boolean).join(" ");
}
function summary(p: ResultPlayer): string {
  return [
    p.arrivedMs > 0 ? `tiba ${clockAt(p.arrivedMs)}` : `sampai meter ${angka(Math.round(p.reached))}`,
    `${angka(p.points)} poin`,
    p.helped > 0 && `menolong ${p.helped} kali`
  ].filter(Boolean).join(", ");
}

/** Layar hasil, dengan susunan yang sama dengan layar depan. */
export class Results {
  readonly screen: Layar;
  private readonly heading = h("h1", { tabindex: "-1" });
  private readonly line = h("p", {});
  private readonly stars = h("ul", { class: "bintang" });
  private readonly score = h("p", { class: "poin-akhir" });
  private readonly who = h("span", {});
  private readonly said = h("span", {});
  private readonly thanks = balon(this.who, this.said);
  private readonly crew = h("ul", { class: "regu", "aria-label": "Yang ikut" });
  private readonly story = h("div", { class: "kisah" });
  private readonly again: HTMLButtonElement;
  private readonly change: HTMLButtonElement;

  constructor(actions: AppActions, dialogs: Dialogs, leave: () => void) {
    const events = dialogs.make({ title: "Kejadian tadi" }, this.story);
    const replay = (btn: HTMLButtonElement, go: boolean): void => {
      attr(btn, "aria-busy", "true");
      actions.again(go);
      // Kalau servernya tidak menjawab, tombolnya bisa ditekan lagi.
      setTimeout(() => attr(btn, "aria-busy", null), 4000);
    };
    this.again = button("Main lagi", () => replay(this.again, true), "utama", { class: "tombol-besar" });
    this.change = button("", () => replay(this.change, false));
    this.screen = new Layar("hasil", [this.heading, this.line], [this.stars, this.score, this.thanks, this.crew, this.again,
      h("div", { class: "kecil" }, this.change, button("Kejadian", () => events.open()), button("Keluar", leave, "biasa", { "aria-label": "Keluar dari armada" }))]);
  }

  focus(): void {
    this.heading.focus({ preventScroll: true });
  }

  /** `host` = boleh memilih misi berikutnya. */
  show(r: MatchResult, moments: readonly Moment[], myId: string, host: boolean): void {
    text(this.change, host ? "Ganti misi" : "Ganti kendaraan");
    const me = r.players.find((p) => p.id === myId);
    const won = r.outcome === "menang";
    const left = JAM.parMs - r.durationMs;
    text(this.heading, ENDING[r.outcome]);
    text(this.line, !won ? EVACUATED : `${clockAt(r.durationMs)}, ${left > 0 ? `${spoken(left)} sebelum` : `${left > -1000 ? "telat tipis" : `telat ${spoken(-left)}`} dari`} 19.00`);
    const goals = [["Sampai", won], ["Sebelum 19.00", won && left > 0], ["Kucing selamat", won && r.cat]] as const;
    this.stars.replaceChildren(...goals.map(([label, got]) => h("li", { class: got && "dapat" }, icon("bintang"), h("span", {}, h("span", { class: "hanya-pembaca" }, got ? "Didapat: " : "Belum: "), label))));
    const deeds = me && me.tricks > 0 ? `${me.tricks} aksi, kombo tertinggi x${me.combo}` : "Lewat mepet mobil menambah poin";
    this.score.replaceChildren(h("strong", {}, angka(r.points)), h("span", {}, "poin"), h("small", {}, deeds));
    const waiting = penungguOf(me?.color ?? "");
    show(this.thanks, won && me !== undefined);
    text(this.who, waiting.nama);
    text(this.said, left > 0 ? waiting.tepat : waiting.telat);
    // Sendirian, semua isinya sudah ada di atas.
    this.crew.replaceChildren(...(r.players.length < 2 ? [] : r.players).map((p) => {
      const color = p.color.startsWith("#") ? p.color : colorHex(p.color);
      const face = faceImage();
      setFace(face, color, p.arrivedMs > 0 ? "senang" : "capek");
      return h("li", { style: `--warna:${color}` }, h("span", { class: "wajah" }, face), h("b", {}, p.id === myId ? `${p.name} (kamu)` : p.name), h("span", {}, summary(p)));
    }));
    show(this.crew, r.players.length > 1);
    this.story.replaceChildren(
      moments.length ? h("ol", {}, ...moments.map((m) => h("li", {}, h("b", {}, clockAt(m.atMs)), h("span", {}, m.text)))) : h("p", {}, "Jalannya mulus. Tidak ada yang mogok atau masuk lubang."),
      h("h3", {}, "Cerita warga"), h("p", {}, factFor(r.runId, r.misi)));
    attr(this.again, "aria-busy", null);
  }
}
