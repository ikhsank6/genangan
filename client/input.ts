import { clamp } from "../shared/map.ts";
import type { SettingsStore, TouchSink } from "./contracts.ts";

const LOOK = 0.0042;
const LOOK_TOUCH = 0.0064;
const TURN_MAX = 2.9;
const PITCH_MIN = -0.3;
const PITCH_MAX = 0.7;
/** Setelah didiamkan selama ini, pandangan kembali ke depan. */
const LOOK_HOLD = 0.8;
const ASSIST_MS = 220;

export interface InputHooks {
  /** Satu ketukan tombol E. */
  assist(): void;
  /** Ada mesin yang bisa dihidupkan. Kalau tidak, menahan E hanya membunyikan klakson sekali. */
  helping(): boolean;
  /** `pick` = pakai pilihan yang sedang disorot saat roda ditutup. */
  wheel(open: boolean, pick: boolean): void;
  wheelMove(dx: number, dy: number): void;
  phrase(i: number): void;
  talk(on: boolean): void;
  chat(): void;
  menu(): void;
  map(): void;
  /** Sedang di jalan: tombol mengemudi berlaku. */
  playing(): boolean;
}

/** Papan ketik, mouse, dan sentuhan menjadi satu keadaan yang dibaca loop permainan. */
export class Input {
  /** −1 rem dan mundur .. 1 gas. */
  throttle = 0;
  /** −1 kiri .. 1 kanan. */
  steer = 0;
  /** Geseran pandangan sementara dari arah kendaraan. */
  lookX = 0;
  lookY = 0;
  readonly touch: TouchSink;
  private readonly keys = new Set<string>();
  private pad = { steer: 0, gas: 0 };
  private jump = false;
  private captured = "";
  private wheelOpen = false;
  private assistTimer = 0;
  private drag = -1;
  private idle = 0;

  constructor(canvas: HTMLCanvasElement, private readonly settings: SettingsStore, private readonly hooks: InputHooks) {
    this.touch = {
      steer: (v) => { this.pad.steer = clamp(v, -1, 1); },
      gas: (v) => { this.pad.gas = clamp(v, -1, 1); },
      jump: () => this.pressJump(),
      assist: (down) => this.assist(down)
    };
    window.addEventListener("keydown", this.onKeyDown, true);
    window.addEventListener("keyup", this.onKeyUp, true);
    window.addEventListener("blur", () => this.release());
    canvas.style.touchAction = "none";
    canvas.addEventListener("pointerdown", (e) => {
      if (this.captured || !hooks.playing() || this.drag >= 0) return;
      this.drag = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
    });
    window.addEventListener("pointermove", this.onPointerMove);
    for (const type of ["pointerup", "pointercancel"] as const) window.addEventListener(type, (e) => { if (e.pointerId === this.drag) this.drag = -1; });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  /** Obrolan, menu, atau peta terbuka: semua tombol dilepas dan kendaraan melaju sampai berhenti sendiri. */
  capture(by: string): void {
    if (by === this.captured) return;
    this.captured = by;
    if (by) this.release();
  }
  /** Melepas semua tombol, misalnya saat jendela kehilangan fokus. */
  release(): void {
    this.keys.clear();
    this.pad = { steer: 0, gas: 0 };
    this.jump = false;
    this.drag = -1;
    this.assist(false);
    this.closeWheel(false);
    this.hooks.talk(false);
  }
  /** Pandangan langsung kembali ke depan. */
  face(): void {
    this.lookX = this.lookY = 0;
  }

  update(dt: number): void {
    const on = (...codes: string[]): number => (!this.captured && codes.some((c) => this.keys.has(c)) ? 1 : 0);
    this.steer = clamp(on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft") + this.pad.steer, -1, 1);
    this.throttle = clamp(on("KeyW", "ArrowUp") - on("KeyS", "ArrowDown") + this.pad.gas, -1, 1);
    this.idle = this.drag >= 0 ? 0 : this.idle + dt;
    if (this.idle < LOOK_HOLD) return;
    const keep = Math.exp(-dt * 5);
    this.lookX *= keep;
    this.lookY *= keep;
  }

  /** true paling banyak sekali untuk tiap tekanan. */
  takeJump(): boolean {
    const was = this.jump;
    this.jump = false;
    return was;
  }
  private pressJump(): void {
    if (this.hooks.playing() && !this.captured) this.jump = true;
  }

  private assist(down: boolean): void {
    clearInterval(this.assistTimer);
    if (!down || this.captured || !this.hooks.playing()) return;
    this.hooks.assist();
    this.assistTimer = window.setInterval(() => { if (this.hooks.helping()) this.hooks.assist(); }, ASSIST_MS);
  }

  private closeWheel(pick: boolean): void {
    if (!this.wheelOpen) return;
    this.wheelOpen = false;
    this.hooks.wheel(false, pick);
  }

  // ---------- Papan ketik ----------

  private onKeyDown = (e: KeyboardEvent): void => {
    const el = e.target instanceof Element ? e.target : null;
    if (el?.closest("input, textarea, select, [contenteditable]") || e.ctrlKey || e.metaKey || e.altKey) return;
    const play = this.hooks.playing();
    if (e.code === "Escape") {
      if (!e.repeat && play) this.hooks.menu();
      return;
    }
    if (e.code === "KeyM" && !e.repeat && play && (!this.captured || this.captured === "peta")) return this.hooks.map();
    if (this.captured) return;
    const button = el?.closest<HTMLElement>("button, a, [role=button]");
    if (e.code === "Enter" && !button && !e.repeat) {
      e.preventDefault();
      return this.hooks.chat();
    }
    if (e.code === "Space" && play) {
      // Tombol yang dipilih dengan Tab tetap bisa ditekan dengan spasi.
      if (button?.matches(":focus-visible")) return;
      button?.blur();
      e.preventDefault();
      if (!e.repeat) this.pressJump();
      return;
    }
    if (/^(Arrow|Key[WASD]$)/.test(e.code)) {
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
    if (e.code === "KeyE") return this.assist(true);
    const digit = /^Digit([1-8])$/.exec(e.code)?.[1];
    if (!digit || !this.wheelOpen) return;
    this.closeWheel(false);
    this.hooks.phrase(Number(digit) - 1);
  };
  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === "KeyE") this.assist(false);
    else if (e.code === "KeyV") this.hooks.talk(false);
    else if (e.code === "KeyQ") this.closeWheel(true);
  };

  // ---------- Mouse dan jari ----------

  private onPointerMove = (e: PointerEvent): void => {
    if (this.captured) return;
    if (this.wheelOpen && e.pointerType === "mouse") return this.hooks.wheelMove(e.movementX, e.movementY);
    if (e.pointerId !== this.drag) return;
    const k = (e.pointerType === "mouse" ? LOOK : LOOK_TOUCH) * this.settings.get().look;
    this.lookX = clamp(this.lookX - e.movementX * k, -TURN_MAX, TURN_MAX);
    this.lookY = clamp(this.lookY + e.movementY * k, PITCH_MIN, PITCH_MAX);
  };
}
