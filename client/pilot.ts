import type { RideMode } from "../shared/state.ts";

/** Belum bergeser sejauh ini dalam `STUCK_SECONDS` berarti hidung kendaraan tertahan sesuatu. */
const STUCK_METERS = 0.8;
const STUCK_SECONDS = 1.1;
const BACK_SECONDS = 0.8;
/** Sesudah mengetuk untuk menolong, kendaraan menunggu selama ini supaya tidak meninggalkan temannya. */
const HELP_SECONDS = 1.2;

export interface PilotView {
  x: number;
  z: number;
  mode: RideMode;
  brake: boolean;
  steer: number;
  /** false = menu terbuka atau pemain sedang tidak di depan layar. */
  free: boolean;
}

/** Gas yang menyala sendiri. Kendaraan yang tertahan mundur sebentar, jadi pemain tanpa tombol mundur tidak pernah buntu. */
export class Pilot {
  private x = NaN;
  private z = 0;
  private still = 0;
  private back = 0;
  private help = 0;

  reset(): void {
    this.x = NaN;
    this.still = this.back = this.help = 0;
  }
  helped(): void {
    this.help = HELP_SECONDS;
  }

  drive(v: PilotView, dt: number): { throttle: number; steer: number } {
    this.help = Math.max(0, this.help - dt);
    const forward = v.free && !v.brake && this.help === 0;
    if (!forward || v.mode !== "jalan" || !(Math.hypot(v.x - this.x, v.z - this.z) < STUCK_METERS)) {
      this.x = v.x;
      this.z = v.z;
      this.still = 0;
    } else this.still += dt;
    if (this.still > STUCK_SECONDS) {
      this.back = BACK_SECONDS;
      this.still = 0;
    }
    this.back = v.mode === "jalan" && forward ? Math.max(0, this.back - dt) : 0;
    // Setir dibalik saat mundur sendiri, supaya hidungnya tetap berputar ke arah yang ditekan pemain.
    if (this.back > 0) return { throttle: -1, steer: -v.steer };
    return { throttle: v.brake ? -1 : forward ? 1 : 0, steer: v.steer };
  }
}
