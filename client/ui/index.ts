import "./styles.css";
import "./choose.css";
import "./home.css";
import "./lobby.css";
import "./results.css";
import "./hud.css";
import type { ArmadaView } from "../../shared/state.ts";
import type { AppActions, HudModel, Screen, SettingsStore, Ui } from "../contracts.ts";
import { Chat } from "./chat.ts";
import { ChooseScreen, Headline, StatStrip } from "./choose.ts";
import { Dialogs } from "./dialog.ts";
import { attr, button, cls, h, show, style, text } from "./dom.ts";
import { Home } from "./home.ts";
import { Hud } from "./hud.ts";
import { Lobby } from "./lobby.ts";
import { JakartaMap } from "./map.ts";
import { Menu, type FriendRow } from "./menu.ts";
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
  /** Siapa saja yang sudah ikut, supaya yang baru masuk di tengah jalan bisa dikabarkan. null = belum mulai. */
  let crew: Set<string> | null = null;

  const back = h("div", { class: "ui-lapis" });
  const front = h("div", { class: "ui-lapis" });
  const toasts = h("div", { class: "kabar", role: "status", "aria-live": "polite" });
  const alarms = h("div", { class: "kabar", role: "alert" });
  root.classList.add("ui");
  const notes = h("div", { class: "kabar-lapis" }, alarms, toasts);
  root.replaceChildren(back, front, notes);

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
  };

  const dialogs = new Dialogs(front, back, () => sync());
  const map = new JakartaMap(dialogs);
  const menu = new Menu({
    actions, settings, dialogs, setMuted,
    touch: () => touching,
    playing: () => screen === "main",
    openMap: () => map.dialog.open(),
    openChat: () => chat.open(),
    toast: (t) => toast(t),
    invite: () => (state ? { code: state.code, url: inviteUrl } : null),
    isHost: () => state !== null && state.hostId === myId,
    friends: () => {
      const list: FriendRow[] = [];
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
  const hud = new Hud(toggleMap, toggleMenu);
  const moments = new Moments();
  const touch = new Touch(actions, () => settings.get().voiceMode === "terbuka", () => wheel.open(true));
  const stage = new StageLink(actions);
  const home = new Home(actions, () => menu.settings.open(), (hex) => stage.color(hex));
  const lobby = new Lobby({ actions, openInvite: () => menu.friends.open(), openMenu: toggleMenu, onPick: (type, style) => stage.vehicle(type, style) });
  const results = new Results(actions, dialogs, () => menu.askLeave());

  const errorHead = new Headline("");
  let onRetry: (() => void) | undefined;
  const errorButton = button("", () => (onRetry ? onRetry() : location.reload()), "utama");
  const errorScreen = new ChooseScreen("pesan", [], [errorHead.el, h("div", { class: "langkah" }, errorButton)]);
  errorHead.asks("");

  const loadHead = new Headline("");
  const loadStrip = new StatStrip(["Menyiapkan jalan"]);
  const loadScreen = new ChooseScreen("muat", [], [loadHead.el, loadStrip.el]);
  loadHead.asks("");
  loadHead.set("Muat", SAFETY);
  const screens = [home.screen, lobby.screen, results.screen, errorScreen, loadScreen];

  back.append(hud.tags.el, hud.el, moments.el, touch.el, chat.el, ...screens.map((x) => x.el), wheel.el);

  /** Menghitung area kosong untuk panggung 3D dan label nama. offset* dipakai karena tidak terpengaruh gerakan masuk. */
  function measure(): void {
    const w = root.clientWidth;
    const t = root.clientHeight;
    const menuScreen = screen === "beranda" ? home.screen : screen === "lobi" ? lobby.screen : screen === "hasil" ? results.screen : null;
    if (menuScreen) {
      const a = menuScreen.free(w, t);
      stage.frame(a.x, a.y, a.w, a.h, w, t);
      hud.tags.area = { from: a.x + 10, to: a.x + a.w - 10, left: [a.y, a.y + a.h], right: [a.y, a.y + a.h] };
      style(hud.tags.el, "clip-path", `inset(${a.y}px ${w - a.x - a.w}px ${t - a.y - a.h}px ${a.x}px)`);
      return;
    }
    style(hud.tags.el, "clip-path", "none");
    if (screen !== "main") return;
    const sides = { left: [0, t] as [number, number], right: [0, t] as [number, number] };
    // Di layar tegak kabar singkat hampir selebar layar, jadi menghalangi kedua sisi.
    const narrow = w <= 700 && t > w;
    for (const el of [...hud.corners, chat.el, ...touch.groups, ...(narrow ? [notes] : [])]) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      for (const key of ["left", "right"] as const) {
        // Hanya sudut di sisi itu yang menghalangi label di tepinya.
        if (el !== notes && (key === "left" ? r.left > w * 0.25 : r.right < w * 0.75)) continue;
        if (r.top + r.height / 2 < t / 2) sides[key][0] = Math.max(sides[key][0], r.bottom);
        else sides[key][1] = Math.min(sides[key][1], r.top);
      }
    }
    hud.tags.area = { from: 12, to: w - 12, ...sides };
    // Obrolan duduk tepat di atas angka air, atau di atas tombol sentuh.
    const under = touching ? touch.groups[0] : hud.water;
    style(root, "--atas-kiri", `${(t - under.getBoundingClientRect().top).toFixed(0)}px`);
  }
  const watch = new ResizeObserver(() => measure());
  for (const el of [root, ...[home, lobby, results].flatMap((x) => [x.screen.corner, x.screen.column]), ...hud.corners, chat.el, ...touch.groups, notes]) watch.observe(el);

  /** Menyamakan apa yang tampil dan siapa yang memegang papan ketik dengan keadaan sekarang. */
  function sync(): void {
    attr(root, "data-layar", screen);
    cls(root, "pakai-sentuh", touching);
    const room = inRoom();
    const loading = room && loadPct < 100;
    show(home.screen.el, screen === "beranda");
    show(lobby.screen.el, screen === "lobi" && !loading);
    show(results.screen.el, screen === "hasil");
    show(errorScreen.el, screen === "galat");
    show(loadScreen.el, loading);
    for (const el of [hud.el, hud.tags.el, moments.el, chat.el]) show(el, room && !loading);
    show(touch.el, touching && screen === "main" && !loading);
    measure();

    const now = chat.isOpen ? "obrolan" : map.dialog.isOpen ? "peta" : dialogs.top ? "menu" : "";
    if (now === captured) return;
    captured = now;
    // Dikabari lebih dulu supaya lepasnya kursor tidak dikira pemain menekan Esc.
    actions.captured(now);
    if (now) {
      touch.release();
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
        touch.release();
        if (next === "main") hud.begin();
      }
      if (next === "beranda" || next === "galat") {
        hud.clear();
        moments.clear();
        chat.clear();
        muted.clear();
        state = null;
        crew = null;
        hudNow = null;
        map.update([], 0);
      }
      if (next === "hasil") moments.clear();
      if (next !== "main") crew = null;
      if (data?.result) results.show(data.result, data.moments ?? [], myId);
      if (data?.error) {
        errorHead.set(data.error.title, data.error.text);
        text(errorButton, data.error.retry ?? "Muat ulang halaman");
        onRetry = data.error.onRetry;
      }
      sync();
      if (next === "beranda") home.shown();
      else if (next === "galat") errorButton.focus();
      else if (next === "hasil") results.focus();
      else if (next === "main" && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    },
    lobby(next, id, url) {
      state = next;
      myId = id;
      inviteUrl = url;
      lobby.update(next, id);
      if (screen === "lobi") moments.countdown(next.phase === "countdown" ? next.countdownMs : 0);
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
      if (screen !== "main" || m.countdownMs > 0) return;
      const known = crew;
      if (known && known.size === m.team.length && m.team.every((t) => known.has(t.id))) return;
      if (known) for (const t of m.team) if (!known.has(t.id)) toast(`${t.name} menyusul`, "kabar");
      crew = new Set(m.team.map((t) => t.id));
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
      loadStrip.set([{ value: String(Math.round(pct)), unit: "%", part: pct / 100, best: false }]);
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
