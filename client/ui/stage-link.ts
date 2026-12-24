import type { VehicleType } from "../../shared/config.ts";
import type { AppActions, Stage } from "../contracts.ts";

type Area = Parameters<Stage["frame"]>[0];

/** Mengingat permintaan terakhir untuk panggung 3D. Panggungnya baru ada setelah dunia selesai dimuat, jadi semuanya dikirim ulang saat ia muncul. */
export class StageLink {
  private target: Stage | null = null;
  private area: Area = { x: 0, y: 0, w: 1, h: 1 };
  private hex = "";
  private type: VehicleType | "" = "";
  private style = 0;
  private pose = false;
  constructor(private readonly actions: AppActions) {}

  /** Kotak kosong dalam piksel, dari kiri atas layar. */
  frame(x: number, y: number, w: number, h: number, screenW: number, screenH: number): void {
    if (!screenW || !screenH) return;
    this.area = { x: x / screenW, y: y / screenH, w: Math.max(0.1, w / screenW), h: Math.max(0.1, h / screenH) };
    if (!this.sync()) this.target?.frame(this.area);
  }
  color(hex: string): void {
    this.hex = hex;
    if (!this.sync()) this.target?.color(hex);
  }
  vehicle(type: VehicleType | "", style: number): void {
    this.type = type;
    this.style = style;
    if (!this.sync()) this.target?.vehicle(type, style);
  }
  posing(on: boolean): void {
    this.pose = on;
    if (!this.sync()) this.target?.posing(on);
  }
  /** true = panggungnya baru dan semua permintaan sudah dikirim. */
  sync(): boolean {
    const now = this.actions.stage;
    if (now === this.target) return false;
    this.target = now;
    now.frame(this.area);
    if (this.hex) now.color(this.hex);
    now.vehicle(this.type, this.style);
    now.posing(this.pose);
    return true;
  }
}
