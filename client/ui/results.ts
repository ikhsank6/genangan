import { ITEMS, rupiah } from "../../shared/config.ts";
import { sectorAt, SECTORS } from "../../shared/map.ts";
import type { ArmadaView, MatchResult, Outcome } from "../../shared/state.ts";
import type { AppActions } from "../contracts.ts";
import { attr, button, clock, cls, h, kain, ponco, show, text } from "./dom.ts";
import { icon } from "./icons.ts";

const TITLE: Record<Outcome, string> = { "": "Perjalanan selesai", menang: "Sampai di flyover", evakuasi: "Dijemput Tim SAR", armada_habis: "Armada habis" };
const STORY: Record<Outcome, string> = {
  "": "Permainan berakhir.",
  menang: "Seluruh rombongan tiba di tempat kering.",
  evakuasi: "Air terlalu tinggi setelah 20 menit. Hasil dihitung sampai sektor terakhir.",
  armada_habis: "Semua kendaraan bermesin mati total. Kalian menunggu jemputan di tempat aman."
};

export class Results {
  readonly el: HTMLElement;
  private readonly box = h("div", { class: "hasil-isi" });
  private readonly again: HTMLButtonElement;
  private readonly wait = h("p", { class: "hasil-tunggu", role: "status" });

  constructor(actions: AppActions, leave: () => void) {
    this.again = button("Main lagi", () => {
      attr(this.again, "aria-busy", "true");
      actions.again();
    }, "utama");
    this.el = h("main", { class: "hasil", hidden: true },
      kain({ class: "kain-hasil" }, this.box, h("footer", { class: "baris hasil-kaki" }, this.again, this.wait, button("Keluar dari armada", leave))));
  }

  show(r: MatchResult): void {
    attr(this.again, "aria-busy", null);
    const sector = SECTORS.find((q) => q.id === r.sector) ?? sectorAt(0);
    const fact = (label: string, value: string): HTMLElement => h("div", {}, h("dt", {}, label), h("dd", {}, value));
    const stars = h("p", { class: "bintang" }, ...[1, 2, 3].map((n) => icon("bintang", n <= r.stars ? "ikon penuh" : "ikon")), h("span", {}, `${r.stars} dari 3 bintang`));
    const items = r.items.map((i) => h("li", { class: i.delivered ? "" : "tinggal" }, h("span", {}, i.name || ITEMS[i.kind].label), h("small", {}, i.delivered ? "sampai di posko" : "tidak sampai"), h("b", {}, i.delivered ? rupiah(i.value) : rupiah(0))));
    const cols: readonly (readonly [string, (p: MatchResult["players"][number]) => string])[] = [
      ["Bantu mogok", (p) => `${p.stallsHelped} kali`], ["Mendorong", (p) => `${Math.round(p.pushesM)} m`], ["Lubang ditemukan", (p) => String(p.holesFound)], ["Mengantar", (p) => String(p.itemsCarried)], ["Hanyut", (p) => `${p.timesSwept} kali`]
    ];
    this.box.replaceChildren(
      h("header", { class: "hasil-kepala" }, h("h1", { class: "judul judul-sedang", tabindex: "-1" }, TITLE[r.outcome]), h("p", { class: "ajakan" }, STORY[r.outcome]), stars),
      h("dl", { class: "hasil-angka" }, fact("Skor", r.score.toLocaleString("id-ID")), fact("Waktu", clock(r.durationMs)), fact("Sampai di", sector.name), fact("Mogok", `${r.stalls} kali`), fact("Kendaraan tiba menyala", String(r.vehiclesArrived))),
      h("section", { class: "hasil-titipan" }, h("h2", {}, "Titipan"),
        items.length ? h("ul", {}, ...items) : h("p", {}, "Tidak ada titipan di perjalanan ini."),
        h("p", { class: "hasil-uang" }, h("span", {}, "Didapat"), h("b", {}, rupiah(r.earned))), h("p", { class: "hasil-uang" }, h("span", {}, "Kas armada sekarang"), h("b", {}, rupiah(r.money)))),
      h("section", { class: "hasil-tim" }, h("h2", {}, "Kerja tim"),
        h("table", {}, h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Nama"), ...cols.map(([label]) => h("th", { scope: "col" }, label)))),
          h("tbody", {}, ...r.players.map((p) => h("tr", {}, h("th", { scope: "row" }, ponco(p.color), h("span", {}, p.name)), ...cols.map(([label, get]) => h("td", { "data-label": label }, get(p)))))))));
  }

  host(state: ArmadaView | null, myId: string): void {
    const mine = state !== null && state.hostId === myId;
    show(this.again, mine);
    const name = state?.players.get(state.hostId)?.name;
    text(this.wait, mine ? "Kas dan peningkatan bengkel tetap tersimpan." : `Menunggu ${name ?? "tuan rumah"} memilih main lagi.`);
    cls(this.wait, "sendiri", !mine);
  }
}
