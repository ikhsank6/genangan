import { clamp } from "../../shared/map.ts";

const DEKAT = 0.35;

/** Kamera mendatar: garis tegak selalu tegak, jadi benda cukup digambar sebagai papan. */
export class Kamera {
  x = 0;
  y = 2.5;
  z = 0;
  yaw = 0;
  /** Lebar dan tinggi layar, titik hilang, dan jarak fokusnya dalam piksel. */
  w = 1;
  h = 1;
  cx = 0;
  hy = 0;
  f = 1;
  private sin = 0;
  private cos = 1;
  private readonly tx = new Float64Array(24);
  private readonly tz = new Float64Array(24);
  private readonly ty = new Float64Array(24);

  layar(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.cx = w / 2;
    this.cakrawala();
    this.f = Math.min(h * 0.86, w * 1.02);
  }
  cakrawala(batas = 1): void {
    this.hy = this.h * Math.min(this.h > this.w ? 0.42 : 0.39, batas);
  }
  arah(yaw: number): void {
    this.yaw = yaw;
    this.sin = Math.sin(yaw);
    this.cos = Math.cos(yaw);
  }
  /** Jarak ke kanan dan ke depan dari kamera, meter. */
  kanan(x: number, z: number): number { return (z - this.z) * this.sin - (x - this.x) * this.cos; }
  maju(x: number, z: number): number { return (x - this.x) * this.sin + (z - this.z) * this.cos; }
  px(kanan: number, maju: number): number { return this.cx + (this.f * kanan) / maju; }
  py(y: number, maju: number): number { return this.hy - (this.f * (y - this.y)) / maju; }

  /** Menambahkan bidang datar [x, y, z, x, y, z, ...] ke jalur gambar, dipotong di depan kamera. false = tidak terlihat. */
  bidang(g: CanvasRenderingContext2D, p: readonly number[]): boolean {
    const n = p.length / 3;
    const { tx, ty, tz } = this;
    let m = 0;
    let [px, py, pz] = [this.kanan(p[n * 3 - 3], p[n * 3 - 1]), p[n * 3 - 2], this.maju(p[n * 3 - 3], p[n * 3 - 1])];
    let [kiri, kanan] = [true, true];
    for (let i = 0; i < n; i++) {
      const qx = this.kanan(p[i * 3], p[i * 3 + 2]);
      const qy = p[i * 3 + 1];
      const qz = this.maju(p[i * 3], p[i * 3 + 2]);
      if ((pz < DEKAT) !== (qz < DEKAT)) {
        const t = (DEKAT - pz) / (qz - pz);
        tx[m] = px + (qx - px) * t; ty[m] = py + (qy - py) * t; tz[m++] = DEKAT;
      }
      if (qz >= DEKAT) { tx[m] = qx; ty[m] = qy; tz[m++] = qz; }
      px = qx; py = qy; pz = qz;
    }
    if (m < 3) return false;
    for (let i = 0; i < m; i++) {
      const sx = this.px(tx[i], tz[i]);
      ty[i] = clamp(this.py(ty[i], tz[i]), -9000, 9000);
      tx[i] = clamp(sx, -9000, 9000);
      if (sx > 0) kiri = false;
      if (sx < this.w) kanan = false;
    }
    if (kiri || kanan) return false;
    g.beginPath();
    g.moveTo(tx[0], ty[0]);
    for (let i = 1; i < m; i++) g.lineTo(tx[i], ty[i]);
    g.closePath();
    return true;
  }
}
