import "./styles.css";
import "./hud.css";
import "./home.css";
import "./menu.css";
import type { ArmadaView } from "../../shared/state.ts";
import type { AppActions, HudModel, Screen, SettingsStore, Ui } from "../contracts.ts";
import { Chat } from "./chat.ts";
import { Dialogs } from "./dialog.ts";
import { attr, button, cls, h, show, style, text } from "./dom.ts";
import { Home } from "./home.ts";
import { Hud } from "./hud.ts";
import { Lobby } from "./lobby.ts";
import { JakartaMap } from "./map.ts";
import { Menu, type VoiceRow } from "./menu.ts";
import { Moments } from "./moments.ts";
import { Results } from "./results.ts";
import { StageLink } from "./stage-link.ts";
import { Touch } from "./touch.ts";
import { Wheel } from "./wheel.ts";

const SAFETY = "Di dunia nyata, menerobos banjir berbahaya. Jangan dicoba.";

export function createUi(root: HTMLElement, actions: AppActions, settings: SettingsStore): Ui {
  let screen: Screen = "beranda";
  let state: ArmadaView | null = null;
  let myId = "";
  let inviteUrl = "";
  let hudNow: HudModel | null = null;
  let loadPct = 100;
  let captured: Parameters<AppActions["captured"]>[0] = "";
  const muted = new Set<string>();

  const back = h("div", { class: "ui-lapis" });
  const front = h("div", { class: "ui-lapis" });
  const toasts = h("div", { class: "kabar", role: "status", "aria-live": "polite" });
  const alarms = h("div", { class: "kabar", role: "alert" });
  root.classList.add("ui");
  root.replaceChildren(back, front, h("div", { class: "kabar-lapis" }, alarms, toasts));

  // Perangkat berlayar sentuh, atau laptop hibrida yang baru saja disentuh.
  let touching = root.dataset.sentuh === "1" || matchMedia("(pointer: coarse)").matches;
  addEventListener("touchstart", () => {
    if (touching) return;
    touching = true;
    sync();
  }, { passive: true });

  const inRoom = (): boolean => screen === "lobi" || screen === "main";
  const setMuted = (id: string, on: boolean): void => {
    if (on) muted.add(id);
    else muted.delete(id);
    actions.mute(id, on);
    if (state) lobby.update(state, myId, inviteUrl);
  };

  const dialogs = new Dialogs(front, back, () => sync());
  const map = new JakartaMap(dialogs);
  const menu = new Menu({
    actions, settings, dialogs, setMuted,
    touch: () => touching,
    playing: () => screen === "main",
    openMap: () => map.dialog.open(),
    voices: () => {
      const list: VoiceRow[] = [];
      state?.players.forEach((p) => { if (p.id !== myId) list.push({ id: p.id, name: p.name, color: p.color, muted: muted.has(p.id) }); });
      if (!list.length) for (const t of hudNow?.team ?? []) if (!t.me) list.push({ id: t.id, name: t.name, color: t.color, muted: t.muted });
      return list;
    }
  });
  const toggleMenu = (): void => {
    if (dialogs.top) dialogs.closeAll();
    else if (inRoom() || screen === "hasil") menu.main.open();
  };
  const toggleMap = (): void => {
    if (map.dialog.isOpen) map.dialog.close();
    else if (!dialogs.top && inRoom()) map.dialog.open();
  };

  const chat = new Chat((t) => actions.chat(t), () => sync());
  const wheel = new Wheel((i) => actions.phrase(i));
  const hud = new Hud(toggleMap, toggleMenu, () => settings.get().toggleHold);
  const moments = new Moments();
  const touch = new Touch(actions, () => settings.get().voiceMode === "terbuka", () => wheel.open(true), () => chat.open());
  const stage = new StageLink(actions);
  const home = new Home(actions, () => menu.settings.open(), (hex) => stage.color(hex));
  const lobby = new Lobby({ actions, dialogs, muted, setMuted, toast: (t) => toast(t), openMap: toggleMap, openMenu: toggleMenu, leave: () => menu.askLeave(), onFold: () => sync() });
  const results = new Results(actions, () => menu.askLeave());

  const errorTitle = h("h1", {});
  const errorText = h("p", {});
  let onRetry: (() => void) | undefined;
  const errorButton = button("", () => (onRetry ? onRetry() : location.reload()), "utama");
  const errorBox = h("main", { class: "layar-tengah", hidden: true }, h("section", { class: "panel kotak-pesan" }, errorTitle, errorText, errorButton));

  const loadFill = h("span", { class: "batang-isi" });
  const loadText = h("b", {});
  const loadBar = h("span", { class: "batang", role: "progressbar", "aria-label": "Menyiapkan jalan", "aria-valuemin": 0, "aria-valuemax": 100 }, loadFill);
  const loadBox = h("div", { class: "layar-tengah layar-muat", hidden: true }, h("section", { class: "panel kotak-pesan" }, h("h2", {}, "Menyiapkan jalan"), h("div", { class: "ukur" }, loadBar, loadText), h("p", {}, SAFETY)));

  back.append(touch.look, hud.tags, hud.el, moments.el, touch.el, chat.el, lobby.el, home.el, results.el, errorBox, loadBox, wheel.el);

  /** Menghitung area kosong untuk label dan petunjuk aksi. offset* dipakai karena tidak terpengaruh gerakan kain. */
  function measure(): void {
    const w = root.clientWidth;
    const t = root.clientHeight;
    if (screen === "beranda") {
      const { title, menu: bars } = home;
      const under = title.offsetTop + title.offsetHeight;
      const beside = bars.offsetLeft > w * 0.3;
      // Tegak: di antara judul dan menu. Mendatar rendah: di bawah judul. Selain itu di kanan menu.
      if (beside) stage.frame(0, under, bars.offsetLeft, t - under - 30, w, t);
      else if (t > w * 1.25) stage.frame(0, under, w, bars.offsetTop - under, w, t);
      else stage.frame(bars.offsetLeft + bars.offsetWidth, t * 0.05, w - bars.offsetLeft - bars.offsetWidth, t * 0.88, w, t);
      return;
    }
    if (screen === "lobi") {
      const { side, cloth } = lobby;
      const gap = 10;
      const under = (el: HTMLElement): number => el.offsetTop + el.offsetHeight + gap;
      const open = cloth.offsetWidth > 0;
      let [top, bottom, from, to] = [gap, t - gap, gap, w - gap];
      if (side.offsetWidth > w * 0.6) {
        top = under(side);
        if (open) bottom = cloth.offsetTop - gap;
      } else {
        from = side.offsetLeft + side.offsetWidth + gap;
        if (open) to = cloth.offsetLeft - gap;
        // Celah di antara dua panel terlalu sempit, jadi dipakai ruang di bawah keduanya.
        if (to - from < 300) [top, from, to] = [Math.max(under(side), under(cloth)), gap, w - gap];
      }
      hud.area = { from, to, left: [top, bottom], right: [top, bottom] };
      for (const [name, v] of [["atas", top], ["bawah", t - bottom], ["kiri", from], ["kanan", w - to]] as const) style(root, `--bebas-${name}`, `${v}px`);
      style(hud.tags, "clip-path", `inset(${top}px ${w - to}px ${t - bottom}px ${from}px)`);
      // Tanpa ruang yang cukup, label dan petunjuk baru muncul setelah pilihan disembunyikan.
      cls(root, "lobi-sempit", bottom - top < 150);
      return;
    }
    style(hud.tags, "clip-path", "none");
    if (screen !== "main") return;
    const sides = { left: [0, t] as [number, number], right: [0, t] as [number, number] };
    for (const el of [...hud.panels, chat.el, ...touch.el.children]) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      for (const key of ["left", "right"] as const) {
        // Hanya panel yang berada di sisi itu yang menghalangi label di tepinya.
        if (key === "left" ? r.left > w * 0.25 : r.right < w * 0.75) continue;
        if (r.top + r.height / 2 < t / 2) sides[key][0] = Math.max(sides[key][0], r.bottom);
        else sides[key][1] = Math.min(sides[key][1], r.top);
      }
    }
    // Umbul-umbul memenuhi tepi kanan, jadi label berhenti di kirinya.
    const banner = hud.banner.el.offsetWidth ? hud.banner.el.offsetLeft - 16 : w;
    hud.area = { from: 12, to: Math.min(w - 12, banner), ...sides };
    // Obrolan duduk tepat di atas regu, berapa pun jumlah orangnya.
    style(root, "--atas-regu", `${(t - hud.team.getBoundingClientRect().top).toFixed(0)}px`);
  }
  const watch = new ResizeObserver(() => measure());
  for (const el of [root, home.title, home.menu, lobby.side, lobby.cloth, ...hud.panels, hud.banner.el, chat.el, ...touch.el.children]) watch.observe(el);

  /** Menyamakan apa yang tampil dan siapa yang memegang papan ketik dengan keadaan sekarang. */
  function sync(): void {
    attr(root, "data-layar", screen);
    cls(root, "pakai-sentuh", touching);
    const room = inRoom();
    show(home.el, screen === "beranda");
    show(lobby.el, screen === "lobi");
    show(hud.el, room);
    show(hud.tags, room);
    show(moments.el, room);
    show(chat.el, room);
    show(results.el, screen === "hasil");
    show(errorBox, screen === "galat");
    show(loadBox, room && loadPct < 100);
    show(touch.look, touching && room);
    show(touch.el, touching && (screen === "main" || (screen === "lobi" && lobby.folded)));
    measure();

    const now = chat.isOpen ? "obrolan" : map.dialog.isOpen ? "peta" : dialogs.top ? "menu" : "";
    if (now === captured) return;
    captured = now;
    // Dikabari lebih dulu supaya lepasnya kursor tidak dikira pemain menekan Esc.
    actions.captured(now);
    if (now) {
      touch.release(false);
      wheel.close();
      if (document.pointerLockElement) document.exitPointerLock();
    } else if (screen === "main" && document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  const stop = (e: KeyboardEvent): void => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  addEventListener("keydown", (e) => {
    if (wheel.key(e) || dialogs.key(e)) return stop(e);
    if (e.code === "KeyM" && dialogs.top === map.dialog) {
      map.dialog.close();
      return stop(e);
    }
    if (e.key === "Escape" && chat.isOpen) {
      chat.close();
      stop(e);
    }
  }, true);
  // Enter dan spasi pada tombol tidak boleh sekaligus membuka obrolan di permainan.
  root.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target instanceof Element && e.target.closest("button,input,a")) e.stopPropagation();
  });
  // Setelah diklik dengan mouse, tombol melepas fokus supaya papan ketik kembali ke karakter.
  root.addEventListener("click", (e) => {
    const btn = e.target instanceof Element ? e.target.closest("button,input[type=radio]") : null;
    if (e.detail > 0 && inRoom() && btn instanceof HTMLElement && btn === document.activeElement && !dialogs.top) btn.blur();
  });

  function toast(message: string, tone: "biasa" | "bahaya" | "kabar" = "biasa"): void {
    const box = tone === "bahaya" ? alarms : toasts;
    const el = h("p", { class: `kabar-isi kabar-${tone}` }, message);
    box.append(el);
    while (box.childElementCount > 3) box.firstElementChild!.remove();
    setTimeout(() => el.remove(), tone === "bahaya" ? 6000 : 4000);
  }

  sync();
  return {
    show(next, data) {
      const before = screen;
      screen = next;
      if (before !== next) {
        dialogs.closeAll();
        chat.close();
        wheel.close();
        touch.release(true);
      }
      if (next === "beranda" || next === "galat") {
        hud.clear();
        moments.clear();
        chat.clear();
        muted.clear();
        state = null;
        hudNow = null;
        map.update([], 0);
      }
      if (next === "hasil") moments.clear();
      if (data?.result) results.show(data.result);
      results.host(state, myId);
      if (data?.error) {
        text(errorTitle, data.error.title);
        text(errorText, data.error.text);
        text(errorButton, data.error.retry ?? "Muat ulang halaman");
        onRetry = data.error.onRetry;
      }
      sync();
      if (next === "beranda") home.shown(touching);
      else if (next === "galat") errorButton.focus();
      else if (next === "hasil") results.el.querySelector<HTMLElement>("h1")?.focus();
      else if (next === "main" && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    },
    lobby(next, id, url) {
      state = next;
      myId = id;
      inviteUrl = url;
      lobby.update(next, id, url);
      if (screen === "lobi") moments.countdown(next.phase === "countdown" ? next.countdownMs : 0);
      if (screen === "hasil") results.host(next, id);
    },
    hud(m) {
      if (!inRoom()) return;
      hudNow = m;
      const now = performance.now();
      moments.countdown(m.countdownMs);
      if (hud.draw(m, now, screen === "main")) {
        for (const t of m.team) if (t.muted) muted.add(t.id); else muted.delete(t.id);
        if (touching) touch.update(m);
      }
      map.update(m.marks, now);
    },
    cutIn(c) {
      if (inRoom()) moments.cutIn(c);
    },
    chapter(id, name) {
      if (screen === "main") moments.chapter(id, name);
    },
    chat: (name, color, message) => chat.add(name, color, message),
    toast,
    loading(pct) {
      loadPct = pct;
      style(loadFill, "transform", `scaleX(${Math.min(1, Math.max(0, pct / 100))})`);
      text(loadText, `${Math.round(pct)}%`);
      attr(loadBar, "aria-valuenow", String(Math.round(pct)));
      home.loading(pct);
      stage.sync();
      sync();
    },
    wheel(open) {
      if (!open) return wheel.close();
      if (inRoom() && !captured) wheel.open(touching && !document.pointerLockElement);
      return -1;
    },
    wheelMove: (dx, dy) => wheel.move(dx, dy),
    openChat() {
      if (inRoom() && !dialogs.top) chat.open();
    },
    toggleMenu,
    toggleMap,
    get blocking() {
      return captured !== "" || !inRoom();
    }
  };
}
