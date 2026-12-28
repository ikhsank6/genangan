import { clamp } from "../shared/map.ts";
import type { TouchSink } from "./contracts.ts";

const ASSIST_MS = 220;
/** Tombol aksi. Panah atas dan W ikut, karena tidak ada tombol gas. */
const ACT = new Set(["Space", "KeyE", "KeyW", "ArrowUp"]);

export interface InputHooks {
  /** Satu ketukan untuk menghidupkan mesin sendiri atau teman. Tanpa keduanya, klakson. */
  assist(): void;
  /** Ada mesin yang bisa dihidupkan. Kalau tidak ada, tombol aksi melompat. */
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
  /** Gas menyala sendiri. Ini hanya rem dan mundur. */
  brake = false;
  /** −1 kiri .. 1 kanan. */
  steer = 0;
  /** Pemain sedang tidak di depan layar, jadi gas otomatis dilepas sampai ia menyentuh sesuatu. */
  away = false;
  readonly touch: TouchSink;
  private readonly keys = new Set<string>();
  private pad = 0;
  private jump = false;
  private captured = "";
  private wheelOpen = false;
  private assistTimer = 0;

  constructor(canvas: HTMLCanvasElement, private readonly hooks: InputHooks) {
    this.touch = {
      steer: (v) => { this.pad = clamp(v, -1, 1); },
      act: (down) => this.act(down)
    };
    window.addEventListener("keydown", this.onKeyDown, true);
    window.addEventListener("keyup", this.onKeyUp, true);
    window.addEventListener("blur", () => {
      this.release();
      this.away = true;
    });
    for (const type of ["focus", "pointerdown", "keydown"] as const) window.addEventListener(type, () => { this.away = false; }, true);
    canvas.style.touchAction = "none";
    window.addEventListener("pointermove", (e) => { if (this.wheelOpen && !this.captured && e.pointerType === "mouse") this.hooks.wheelMove(e.movementX, e.movementY); });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  /** Obrolan, menu, atau peta terbuka: semua tombol dilepas dan kendaraan berhenti sendiri. */
  capture(by: string): void {
    if (by === this.captured) return;
    this.captured = by;
    if (by) this.release();
  }
  /** Melepas semua tombol, misalnya saat jendela kehilangan fokus. */
  release(): void {
    this.keys.clear();
    this.pad = 0;
    this.jump = false;
    this.act(false);
    this.closeWheel(false);
    this.hooks.talk(false);
  }
  /** Tidak ada menu yang menahan kendaraan. */
  get free(): boolean { return !this.captured && !this.away; }

  update(): void {
    const on = (...codes: string[]): number => (!this.captured && codes.some((c) => this.keys.has(c)) ? 1 : 0);
    this.steer = clamp(on("KeyD", "ArrowRight") - on("KeyA", "ArrowLeft") + this.pad, -1, 1);
    this.brake = on("KeyS", "ArrowDown") > 0;
  }

  /** true paling banyak sekali untuk tiap tekanan. */
  takeJump(): boolean {
    const was = this.jump;
    this.jump = false;
    return was;
  }

  /** Satu tombol untuk semuanya: menghidupkan mesin kalau ada yang mogok, selain itu melompat. Menahannya sama dengan mengetuk berulang. */
  private act(down: boolean): void {
    clearInterval(this.assistTimer);
    if (!down || this.captured || !this.hooks.playing()) return;
    if (!this.hooks.helping()) {
      this.jump = true;
      return;
    }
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
    if (ACT.has(e.code) && play) {
      // Tombol yang dipilih dengan Tab tetap bisa ditekan dengan spasi.
      if (e.code === "Space" && button?.matches(":focus-visible")) return;
      button?.blur();
      e.preventDefault();
      if (!e.repeat) this.act(true);
      return;
    }
    if (/^(Arrow|Key[ASD]$)/.test(e.code)) {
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
    if (e.code === "KeyH" && play) return this.hooks.assist();
    const digit = /^Digit([1-8])$/.exec(e.code)?.[1];
    if (!digit || !this.wheelOpen) return;
    this.closeWheel(false);
    this.hooks.phrase(Number(digit) - 1);
  };
  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (ACT.has(e.code)) this.act(false);
    else if (e.code === "KeyV") this.hooks.talk(false);
    else if (e.code === "KeyQ") this.closeWheel(true);
  };
}
