// Tipe model 3D. Hanya dipakai untuk memotret gambar 2D dan pratinjau di dev/.
import type { Group, Object3D, Scene } from "three";
import type { ItemKind, VehicleType } from "../../shared/config.ts";
import type { Expression } from "../../client/contracts.ts";

export type { Expression };
export type Quality = "rendah" | "sedang" | "tinggi";

/** diam = berdiri, naik = di kendaraan, dorong = berjalan mendorong kendaraan yang mogok, senang dan sedih = layar hasil. */
export type AvatarAct = "diam" | "naik" | "dorong" | "senang" | "sedih";
export interface AvatarPose {
  act: AvatarAct;
  /** Menentukan pose naik dan mendorong. */
  riding: VehicleType;
  /** Titik genggam setang dari tanah dan tengah motor, dalam meter. */
  grip?: readonly [number, number];
  /** Posisi panggul dari tanah dan tengah jok. */
  seat?: readonly [number, number];
  /** Foto wajah dari depan untuk petak pilihan. */
  potret?: boolean;
  /** m/s di tanah. */
  speed: number;
  /** −1..1, positif = kanan. Badan ikut miring. */
  steer: number;
  /** Tinggi roda di atas permukaan saat di udara, meter. 0 = menapak. */
  air: number;
  /** Kedalaman air di kaki. */
  depth: number;
  expression: Expression;
  talking: boolean;
  /** Sisa detik bergaya setelah tokoh atau kendaraannya baru dipilih, mulai 1,2. 0 = tidak bergaya. */
  flair: number;
  /** Sisa detik gerakan tangan untuk frasa. */
  wave: number;
  /** Kekuatan angin 0..1 untuk rambut dan baju. */
  wind: number;
  /** 0 = penuh, 1 = setengah transparan (menyambung ulang), 2 = siluet (memuat). */
  ghost: 0 | 1 | 2;
}
export interface AvatarView {
  /** Titik nol di telapak kaki, atau di dudukan saat `act` "naik". Wajah menghadap +z. */
  readonly root: Group;
  update(p: AvatarPose, dt: number, time: number): void;
  dispose(): void;
}
/** makeAvatar(colorHex): satu warna di COLORS = satu tokoh. */
export type MakeAvatar = (color: string) => AvatarView;
/** makeItem(kind, seed) */
export type MakeItem = (kind: ItemKind, seed: number) => Object3D;

export interface Fx {
  /** Asap: "putih" saat batuk, "hitam" saat mogok . */
  smoke(x: number, y: number, z: number, kind: "putih" | "hitam"): void;
  splash(x: number, y: number, z: number, strength: number): void;
  update(dt: number): void;
  setQuality(q: Quality): void;
}
/** createFx(scene, quality) */
export type CreateFx = (scene: Scene, quality: Quality) => Fx;
