import { colorHex, STARS } from "../../shared/config.ts";
import type { MatchResult, ResultPlayer } from "../../shared/state.ts";
import type { AppActions, Moment } from "../contracts.ts";
import { ENDING, factFor } from "./cerita.ts";
import { ChooseScreen, Headline } from "./choose.ts";
import type { Dialogs } from "./dialog.ts";
import { attr, button, clock, h } from "./dom.ts";
import { icon } from "./icons.ts";
import { faceImage, setFace } from "./portraits.ts";

/** Julukan dan siapa saja yang pantas mendapatnya. Hanya dari catatan perjalanan ini. */
interface Honor { name: string; of(all: readonly ResultPlayer[]): readonly ResultPlayer[] }
const top = (all: readonly ResultPlayer[], of: (p: ResultPlayer) => number): readonly ResultPlayer[] => {
  const best = Math.max(0, ...all.map(of));
  return best > 0 ? all.filter((p) => of(p) === best) : [];
};
const HONORS: readonly Honor[] = [
  { name: "Montir", of: (all) => top(all, (p) => p.helped) },
  { name: "Kurir", of: (all) => top(all, (p) => p.items) },
  { name: "Paling cepat", of: (all) => top(all, (p) => (p.arrivedMs > 0 ? 1 / p.arrivedMs : 0)) },
  { name: "Paling kering", of: (all) => all.filter((p) => p.stalls === 0) }
];

/** Satu orang satu julukan, dibagi supaya sebanyak mungkin orang kebagian. Sendirian tidak ada yang dibandingkan. */
function honorsFor(all: readonly ResultPlayer[]): Map<string, string> {
  let best = new Map<string, string>();
  const walk = (i: number, given: Map<string, string>): void => {
    if (given.size > best.size) best = new Map(given);
    if (i === HONORS.length) return;
    for (const p of HONORS[i].of(all)) if (!given.has(p.id)) walk(i + 1, new Map(given).set(p.id, HONORS[i].name));
    walk(i + 1, given);
  };
  if (all.length > 1) walk(0, new Map());
  return best;
}

/** "12 menit 22 detik" */
function spoken(ms: number): string {
  const t = Math.round(ms / 1000);
  return [t >= 60 && `${Math.floor(t / 60)} menit`, t % 60 > 0 && `${t % 60} detik`].filter(Boolean).join(" ") || "0 detik";
}

export class Results {
  readonly screen: ChooseScreen;
  private readonly headline = new Headline("");
  private readonly strip = h("ul", { class: "strip hasil-strip" });
  private readonly rows = h("tbody", {});
  private readonly story = h("div", { class: "kisah" });
  private readonly again: HTMLButtonElement;

  constructor(actions: AppActions, dialogs: Dialogs, leave: () => void) {
    const events = dialogs.make({ title: "Kejadian tadi" }, this.story);
    this.again = button("Main lagi", () => {
      attr(this.again, "aria-busy", "true");
      actions.again();
      // Kalau servernya tidak menjawab, tombolnya bisa ditekan lagi.
      setTimeout(() => attr(this.again, "aria-busy", null), 4000);
    }, "utama");
    const table = h("table", { class: "hasil-regu" }, h("thead", {}, h("tr", {}, h("th", { scope: "col", colspan: 2 }, h("span", { class: "hanya-pembaca" }, "Nama")),
      ...["Tiba", "Titipan", "Bantu"].map((t) => h("th", { scope: "col" }, t)))), this.rows);
    this.screen = new ChooseScreen("hasil", [button("Kejadian", () => events.open(), "gelap"), button("Keluar", leave, "gelap", { "aria-label": "Keluar dari armada" })],
      [this.headline.el, this.strip, table, h("div", { class: "langkah" }, this.again)]);
  }

  focus(): void {
    this.headline.focus();
  }

  show(r: MatchResult, moments: readonly Moment[], myId: string): void {
    attr(this.again, "aria-busy", null);
    this.headline.asks(spoken(r.durationMs));
    this.headline.set(...ENDING[r.outcome]);

    const cell = (head: Node | string, label: string, note = ""): HTMLElement => h("li", {}, h("b", {}, head), h("span", {}, note && h("span", { class: "hanya-pembaca" }, note), label));
    const star = (label: string, i: number): HTMLElement => cell(icon("bintang", i < r.stars ? "ikon penuh" : "ikon"), label, i < r.stars ? "Bintang didapat: " : "Bintang belum didapat: ");
    this.strip.replaceChildren(...["sampai", ...STARS.map((part) => `${Math.round(part * 100)}% titipan`)].map(star),
      cell(`${r.score}/${r.total}`, "titipan"), cell(r.points.toLocaleString("id-ID"), "nilai"));

    const honors = honorsFor(r.players);
    this.rows.replaceChildren(...r.players.map((p) => {
      const color = p.color.startsWith("#") ? p.color : colorHex(p.color);
      const face = faceImage();
      setFace(face, color, p.arrivedMs > 0 ? "senang" : "capek");
      const honor = honors.get(p.id);
      return h("tr", { style: `--warna:${color}` }, h("td", {}, h("span", { class: "wajah-petak" }, face)),
        h("th", { scope: "row" }, h("span", {}, p.id === myId ? `${p.name} (kamu)` : p.name), honor && h("b", {}, honor)),
        h("td", {}, p.arrivedMs > 0 ? clock(p.arrivedMs) : `${Math.round(p.reached).toLocaleString("id-ID")} m`), h("td", {}, String(p.items)), h("td", {}, String(p.helped)));
    }));

    this.story.replaceChildren(
      moments.length ? h("ol", {}, ...moments.map((m) => h("li", {}, h("b", {}, clock(m.atMs)), h("span", {}, m.text)))) : h("p", {}, "Tidak ada kejadian besar di perjalanan ini."),
      h("h3", {}, "Cerita warga"), h("p", {}, factFor(r.runId)));
  }
}
