import { clamp } from "../shared/map.ts";
import type { SettingsStore, TouchSink } from "./contracts.ts";

const GAS_SECONDS = 1.2;
const GAS_SOFT = 0.45;
const GAS_DROP_SECONDS = 0.22;
const TAP_MS = 220;
const LOOK = 0.0024;
const LOOK_TOUCH = 0.0052;
const PITCH_MIN = -0.55;
const PITCH_MAX = 1.05;

export interface InputHooks {
  tap(): void;
  /** Mulai atau berhenti aksi tahan. Mengembalikan false kalau tidak ada yang bisa ditahan. */
  hold(on: boolean): boolean;
  canTap(): boolean;
  tool(): void;
  slot(i: 0 | 1): void;
  starter(): void;
  horn(): void;
  /** `pick` = pakai pilihan yang sedang disorot saat roda ditutup. */
  wheel(open: boolean, pick: boolean): void;
  wheelMove(dx: number, dy: number): void;
  phrase(i: number): void;
  talk(on: boolean): void;
  chat(): void;
  menu(): void;
  map(): void;
  /** Sedang di permainan: mouse boleh dikunci dan tombol aksi berlaku. */
  playing(): boolean;
}

/** Papan ketik, mouse, dan sentuhan menjadi satu keadaan yang dibaca loop permainan. */
export class Input {
  moveX = 0;
  moveY = 0;
  throttle = 0;
  yaw = 0;
  pitch = 0.18;
  /** Detik sejak pemain terakhir menggeser pandangan. */
  lookIdle = 99;
  readonly touch: TouchSink;
  private readonly keys = new Set<string>();
  private stick = { x: 0, y: 0 };
  private lever = 0;
  private captured = "";
  private wheelOpen = false;
  private pressTimer = 0;
  private holding = false;
  private pressed = false;
  private pressedAt = 0;
  private drag: { id: number; moved: number; at: number } | null = null;
  private ownUnlock = false;
  private unlockedAt = 0;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly settings: SettingsStore, private readonly hooks: InputHooks) {
    this.touch = {
      move: (x, y) => { this.stick = { x: clamp(x, -1, 1), y: clamp(y, -1, 1) }; },
      gas: (v) => { this.lever = clamp(v, 0, 1); },
      look: (dx, dy) => this.turn(dx, dy, LOOK_TOUCH)
    };
    window.addEventListener("keydown", this.onKeyDown, true);
    window.addEventListener("keyup", this.onKeyUp, true);
    window.addEventListener("blur", () => this.release());
    canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    window.addEventListener("pointercancel", () => { this.drag = null; });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    document.addEventListener("pointerlockchange", this.onLockChange);
  }

  private get locked(): boolean { return document.pointerLockElement === this.canvas; }

  /** Obrolan, menu, atau peta terbuka: berjalan berhenti, gas pengemudi tetap di nilai terakhir. */
  capture(by: string): void {
    if (by === this.captured) return;
    this.captured = by;
    if (!by) return;
    this.closeWheel(false);
    this.endPress();
    this.hooks.talk(false);
    this.unlock();
  }
  unlock(): void {
    if (!this.locked) return;
    this.ownUnlock = true;
    document.exitPointerLock();
  }
  /** Melepas semua tombol, misalnya saat jendela kehilangan fokus. */
  release(): void {
    this.keys.clear();
    this.stick = { x: 0, y: 0 };
    this.lever = 0;
    this.closeWheel(false);
    this.endPress();
    this.hooks.talk(false);
  }

  update(dt: number): void {
    this.lookIdle += dt;
    if (this.captured) {
      this.moveX = 0;
      this.moveY = 0;
      return;
    }
    const k = this.keys;
    const x = (k.has("KeyD") || k.has("ArrowRight") ? 1 : 0) - (k.has("KeyA") || k.has("ArrowLeft") ? 1 : 0) + this.stick.x;
    const forward = k.has("KeyW") || k.has("ArrowUp");
    const y = (forward ? 1 : 0) - (k.has("KeyS") || k.has("ArrowDown") ? 1 : 0) + this.stick.y;
    const len = Math.max(1, Math.hypot(x, y));
    this.moveX = x / len;
    this.moveY = y / len;
    const soft = k.has("ShiftLeft") || k.has("ShiftRight");
    const goal = Math.max(forward ? (soft ? GAS_SOFT : 1) : 0, this.lever);
    // Tuas sentuh sudah halus di jari, jadi tidak perlu ditahan 1,2 detik lagi.
    const up = this.lever > 0 ? 6 : 1 / GAS_SECONDS;
    this.throttle += clamp(goal - this.throttle, -dt / GAS_DROP_SECONDS, dt * up);
  }

  /** Tombol konteks dari papan ketik maupun layar sentuh. */
  context(down: boolean, at = performance.now()): void {
    if (down) {
      if (this.pressed) return;
      if (this.holding) return this.stopHold();
      this.pressed = true;
      this.pressedAt = at;
      this.pressTimer = window.setTimeout(() => {
        this.pressTimer = 0;
        this.holding = this.hooks.hold(true);
      }, TAP_MS);
      return;
    }
    if (!this.pressed) return;
    this.pressed = false;
    if (this.pressTimer) {
      clearTimeout(this.pressTimer);
      this.pressTimer = 0;
      if (this.settings.get().toggleHold && !this.hooks.canTap()) this.holding = this.hooks.hold(true);
      else this.hooks.tap();
      return;
    }
    // Saat halaman tersendat, waktu tahan bisa habis sebelum lepasnya tombol sempat dibaca. Itu tetap ketukan.
    if (at - this.pressedAt < TAP_MS && this.hooks.canTap()) {
      if (this.holding) this.stopHold();
      return this.hooks.tap();
    }
    if (this.holding && !this.settings.get().toggleHold) this.stopHold();
  }
  /** Server menyelesaikan atau membatalkan aksi tahan. */
  holdEnded(): void {
    this.holding = false;
  }
  private stopHold(): void {
    this.holding = false;
    this.hooks.hold(false);
  }
  private endPress(): void {
    clearTimeout(this.pressTimer);
    this.pressTimer = 0;
    this.pressed = false;
    if (this.holding) this.stopHold();
  }

  private closeWheel(pick: boolean): void {
    if (!this.wheelOpen) return;
    this.wheelOpen = false;
    this.hooks.wheel(false, pick);
  }

  private turn(dx: number, dy: number, scale: number): void {
    const k = scale * this.settings.get().look;
    this.yaw -= dx * k;
    this.pitch = clamp(this.pitch + dy * k, PITCH_MIN, PITCH_MAX);
    this.lookIdle = 0;
  }

  // ---------- Papan ketik ----------

  private typing(e: KeyboardEvent): boolean {
    const el = e.target as HTMLElement | null;
    return !!el?.closest?.("input, textarea, select, [contenteditable]");
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    const play = this.hooks.playing();
    if (e.code === "Escape") {
      if (!e.repeat && play && performance.now() - this.unlockedAt > 250) this.hooks.menu();
      return;
    }
    if (e.code === "KeyM" && !e.repeat && play && (!this.captured || this.captured === "peta")) return this.hooks.map();
    if (this.captured) return;
    // Enter dan spasi pada tombol yang terfokus tetap milik tombol itu.
    const onButton = !!(e.target as HTMLElement | null)?.closest?.("button, a, [role=button]");
    if (e.code === "Enter" && !onButton && !e.repeat) {
      e.preventDefault();
      return this.hooks.chat();
    }
    if (/^(Arrow|Key[WASD]$|Shift)/.test(e.code)) {
      this.keys.add(e.code);
      if (e.code.startsWith("Arrow") && play) e.preventDefault();
      return;
    }
    if (e.repeat) return;
    if (e.code === "KeyQ") {
      this.wheelOpen = true;
      return this.hooks.wheel(true, false);
    }
    if (e.code === "KeyV") return this.hooks.talk(true);
    if (e.code === "KeyH") return this.hooks.horn();
    const digit = /^Digit([1-8])$/.exec(e.code)?.[1];
    if (digit && this.wheelOpen) {
      this.closeWheel(false);
      return this.hooks.phrase(Number(digit) - 1);
    }
    if (!play) return;
    if (e.code === "KeyE") this.context(true, e.timeStamp);
    else if (e.code === "KeyR") this.hooks.starter();
    else if (digit === "1" || digit === "2") this.hooks.slot(digit === "1" ? 0 : 1);
  };
  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === "KeyE") this.context(false, e.timeStamp);
    else if (e.code === "KeyV") this.hooks.talk(false);
    else if (e.code === "KeyQ") this.closeWheel(true);
  };

  // ---------- Mouse ----------

  private onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType !== "mouse" || e.button !== 0 || this.captured) return;
    if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) document.activeElement.blur();
    if (this.locked) return this.hooks.tool();
    this.drag = { id: e.pointerId, moved: 0, at: performance.now() };
    if (!this.hooks.playing()) return;
    // Browser menolak penguncian ulang sesaat setelah Esc. Menggeser dengan tombol mouse tetap jalan.
    const asked = this.canvas.requestPointerLock?.() as Promise<void> | undefined;
    asked?.catch?.(() => undefined);
  };
  private onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType !== "mouse" || this.captured) return;
    if (this.wheelOpen) return this.hooks.wheelMove(e.movementX, e.movementY);
    if (!this.locked && this.drag?.id !== e.pointerId) return;
    if (this.drag) this.drag.moved += Math.abs(e.movementX) + Math.abs(e.movementY);
    this.turn(e.movementX, e.movementY, LOOK);
  };
  private onPointerUp = (e: PointerEvent): void => {
    const d = this.drag;
    if (d?.id !== e.pointerId) return;
    this.drag = null;
    // Tanpa penguncian mouse, klik singkat memakai alat dan geseran memutar kamera.
    if (!this.locked && this.hooks.playing() && !this.captured && d.moved < 6 && performance.now() - d.at < 250) this.hooks.tool();
  };
  private onLockChange = (): void => {
    if (this.locked) {
      this.drag = null;
      this.ownUnlock = false;
      return;
    }
    const own = this.ownUnlock;
    this.ownUnlock = false;
    this.unlockedAt = performance.now();
    // Esc melepas mouse tanpa mengirim ketukan tombol ke halaman, jadi menunya dibuka dari sini.
    if (!own && !this.captured && this.hooks.playing() && document.hasFocus()) this.hooks.menu();
  };
}
