import * as THREE from "three";
import { baseDepth, headingAt, lerp, OBSTACLES, RAMPS, SAFE_POSTS, toWorld, walkEdge, type Obstacle } from "../../shared/map.ts";
import type { Quality } from "../contracts.ts";
import { B, PARENT, reach } from "./avatar.ts";
import { surface } from "./bahan.ts";
import { mulberry } from "./builder.ts";
import { Shape } from "./props.ts";
import { KERB, kerbTop } from "./terrain.ts";

/**
 * Warga di pinggir jalan: orang lewat, orang nongkrong, pedagang, dan pemancing. Hanya hiasan.
 * Tidak ada tabrakan, jadi semuanya berada di luar batas jalan kaki, di atap mobil, atau di flyover sesudah garis finis.
 * Satu rombongan = satu geometri dan satu kerangka.
 */

type P3 = readonly [number, number, number];
type Act = "jalan" | "berdiri" | "duduk" | "sila" | "jongkok";
type Hold = "" | "payung" | "hp" | "kopi" | "mangkuk" | "joran" | "sendok" | "kresek" | "kartu";
type Kind = "bapak" | "mas" | "ibu" | "mbak" | "kakek" | "pekerja";

export interface Porch { x: number; y: number; z: number; yaw: number }
interface Seat {
  act: Act;
  hold: Hold;
  kind: Kind;
  /** Di mana ia berada saat diam. Untuk orang lewat dihitung tiap frame. */
  x: number; y: number; z: number; yaw: number;
  /** Tinggi dudukan dari lantai. */
  seat: number;
  walk?: Walk;
}
interface Walk { side: -1 | 1; from: number; to: number; pace: number; offset: number; phase: number }

// ---------- Ukuran tubuh, meter ----------

const HIP = 0.87;
const CHEST = 0.11; // di atas pinggul
const NECK = 0.34; // di atas dada
const SHOULDER_X = 0.165;
const SHOULDER_Y = 0.29;
const UPPER = 0.25;
const FORE = 0.235;
const LEG_X = 0.085;
const THIGH = 0.4;
const SHIN = 0.4;
const ANKLE = 0.07;
const HEAD_Y = 1.52;

const REST: P3[] = [
  [0, HIP, 0], [0, CHEST, 0], [0, NECK, 0],
  [SHOULDER_X, SHOULDER_Y, 0], [0, -UPPER, 0], [-SHOULDER_X, SHOULDER_Y, 0], [0, -UPPER, 0],
  [LEG_X, 0, 0], [0, -THIGH, 0], [0, -SHIN, 0], [-LEG_X, 0, 0], [0, -THIGH, 0], [0, -SHIN, 0]
];
/** Kepala dibentuk besar supaya mudah diatur, lalu dikecilkan ke ukuran manusia di tulangnya. */
const HEAD_SCALE = 0.79;
const solid = surface();

/** Titik di permukaan kepala untuk arah (x, y, z). Dagu meruncing, belakang kepala bulat. */
function headPoint(x: number, y: number, z: number, grow: number, out: THREE.Vector3): THREE.Vector3 {
  const low = Math.max(0, -y);
  const narrow = 1 - 0.46 * low ** 1.7;
  const back = z < 0 ? 1 - 0.35 * low : 1 - 0.16 * low ** 2;
  return out.set(x * 0.142 * narrow * grow, HEAD_Y + y * 0.162 * grow, 0.005 + z * 0.146 * back * grow);
}

function skull(grow: number, seg: number, rings: number, move?: (n: THREE.Vector3) => number): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, seg, rings);
  const p = g.getAttribute("position");
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    n.fromBufferAttribute(p, i).normalize();
    const k = grow * (move?.(n) ?? 1);
    headPoint(n.x, n.y, n.z, k, n);
    p.setXYZ(i, n.x, n.y, n.z);
  }
  g.computeVertexNormals();
  return g;
}

// ---------- Rupa ----------

const SKIN = ["#b07a52", "#9c6743", "#8a5838", "#bd8a63", "#7c4e32"];
const HAIR = ["#1a1614", "#211b18", "#2a221d"];
const INKY = "#1b1512";
const BONES = 13;
/** Kerangka satu orang: tulang tubuh ditambah satu tulang untuk barang di tangan. */
const ITEM = BONES;
const PER = BONES + 1;

interface Look { kind: Kind; skin: string; hair: string; top: string; bottom: string; trim: string }
const TOPS: Record<Kind, readonly string[]> = {
  bapak: ["#b9b4a6", "#6f8296", "#8d7a4e"], mas: ["#8a4a3a", "#4c6a63", "#3f4656", "#a7a39a", "#25272b"], ibu: ["#7d4a58", "#5b4f6b", "#4a6555", "#8f6a45"],
  mbak: ["#b59b98", "#86988f", "#b09a72"], kakek: ["#6d4a32", "#55485a"], pekerja: ["#3d5470", "#7a4438", "#464b58"]
};
const BOTTOMS: Record<Kind, readonly string[]> = {
  bapak: ["#3a4e5e", "#5c3a42", "#3e5244"], mas: ["#2f3746", "#4a3f36"], ibu: ["#7d4a58"], mbak: ["#2f3a52", "#4b3640"], kakek: ["#3a3840"], pekerja: ["#2a2d38", "#3b342e"]
};
function lookOf(kind: Kind, rng: () => number): Look {
  const pick = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)];
  const top = pick(TOPS[kind]);
  return { kind, skin: pick(SKIN), hair: kind === "kakek" ? "#a9a6a0" : pick(HAIR), top, bottom: kind === "ibu" ? top : pick(BOTTOMS[kind]), trim: pick(["#a88b45", "#8f4b42", "#55707c", "#aaa69c"]) };
}

/** Badan dan barang bawaan. `b` = tulang pertama orang ini. */
function body(s: Shape, k: Look, b: number, hold: Hold): void {
  const { skin, hair, top, bottom, kind } = k;
  const bone = (id: number): { bone: number } => ({ bone: b + id });
  const long = kind === "kakek" || kind === "pekerja" || kind === "mbak";
  const wrap = kind === "bapak" || kind === "ibu";
  const wide = kind === "bapak" ? 1.12 : 1;
  s.ball([0, 0.885, 0], [0.13 * wide, 0.1, 0.1 * wide], bottom, bone(B.hips), 9, 5);
  s.limb([0, 0.95, 0], [0, 1.2, 0], 0.122 * wide, 0.135, top, { bone: b + B.hips, bend: { bone: b + B.chest, weight: (_x, y) => (y - 0.93) / 0.1 } }, 10, 0.78);
  s.limb([-0.12, 1.25, 0], [0.12, 1.25, 0], 0.06, 0.06, top, bone(B.chest), 7);
  s.tube([0, 1.34, 0], 0.047, 0.044, 0.12, 1, skin, bone(B.chest), 7);
  for (const side of [1, -1]) {
    const arm = side > 0 ? B.armL : B.armR;
    const fore = side > 0 ? B.foreL : B.foreR;
    const x = side * SHOULDER_X;
    const y = HIP + CHEST + SHOULDER_Y;
    const sleeve = kind === "ibu" || kind === "pekerja" || kind === "kakek";
    s.limb([x, y, 0], [x, y - (sleeve ? UPPER : 0.15), 0], 0.056, sleeve ? 0.045 : 0.052, top, bone(arm), 7);
    if (!sleeve) s.tube([x, y - 0.19, 0], 0.036, 0.038, 0.13, 1, skin, bone(arm), 7);
    s.limb([x, y - UPPER, 0], [x, y - UPPER - FORE, 0], 0.04, 0.031, sleeve ? top : skin, bone(fore), 7);
    s.ball([x, y - UPPER - FORE - 0.05, 0.006], [0.034, 0.058, 0.044], skin, bone(fore), 7, 5);

    const thigh = side > 0 ? B.thighL : B.thighR;
    const shin = side > 0 ? B.shinL : B.shinR;
    const foot = side > 0 ? B.footL : B.footR;
    const lx = side * LEG_X;
    const knee = HIP - THIGH;
    if (!wrap) s.limb([lx, HIP - 0.02, 0], [lx, knee, 0], 0.082, 0.064, bottom, bone(thigh), 8);
    if (long) s.limb([lx, knee, 0], [lx, ANKLE + 0.05, 0], 0.062, 0.056, bottom, bone(shin), 8);
    else {
      if (!wrap) s.tube([lx, knee - 0.05, 0], 0.07, 0.063, 0.12, 1, bottom, bone(shin), 8);
      s.limb([lx, knee - 0.04, 0], [lx, ANKLE, 0], 0.046, 0.033, skin, bone(shin), 7);
    }
    s.limb([lx, 0.045, -0.04], [lx, 0.04, 0.13], 0.042, 0.044, skin, bone(foot), 7, 0.8);
    s.box([lx, 0.012, 0.045], [0.1, 0.024, 0.26], k.trim, bone(foot));
  }
  if (wrap) {
    // Sarung dan daster: tabung lebar yang mengikuti kedua paha, lalu kedua betis.
    const left = (x: number): number => THREE.MathUtils.smoothstep(-x, -0.07, 0.07);
    const knee = HIP - THIGH;
    s.tube([0, (HIP + knee) / 2 + 0.03, 0], 0.17, 0.14, THIGH + 0.06, 0.8, bottom, { bone: b + B.thighL, bend: { bone: b + B.thighR, weight: left }, shade: (_x, y) => (kind === "bapak" && y < 0.6 ? k.trim : null) }, 12);
    s.tube([0, knee - 0.12, 0], 0.19, 0.168, 0.26, 0.8, bottom, { bone: b + B.shinL, bend: { bone: b + B.shinR, weight: left } }, 12);
  }

  const H = bone(B.head);
  s.add(skull(1, 11, 8), NONE, skin, H);
  if (kind === "ibu") {
    // Kerudung: membingkai wajah lalu jatuh ke dada.
    s.add(skull(1.17, 11, 8, (n) => (n.z > 0.45 && n.y < 0.62 && Math.abs(n.x) < 0.72 ? 0.8 : 1)), NONE, k.trim, H);
    s.tube([0, 1.3, 0.005], 0.2, 0.1, 0.24, 0.82, k.trim, bone(B.chest), 10);
  } else {
    s.add(skull(1.1, 11, 8, (n) => (n.z > 0.12 && n.y < 0.48 ? 0.82 : n.y < -0.5 ? 0.82 : 1)), NONE, hair, H);
    for (const side of [1, -1]) s.ball([side * 0.14, 1.5, -0.005], [0.022, 0.034, 0.026], skin, H, 6, 4);
    if (kind === "mbak") {
      s.ball([0, 1.6, -0.17], [0.05, 0.05, 0.045], k.trim, H, 7, 4);
      s.limb([0, 1.58, -0.19], [0, 1.33, -0.2], 0.055, 0.018, hair, H, 7);
    }
    if (kind === "bapak") s.tube([0, 1.66, -0.005], 0.158, 0.15, 0.11, 1.02, "#22242a", H, 12);
    if (kind === "pekerja") {
      s.ball([0, 1.6, 0], [0.165, 0.12, 0.168], k.trim, H, 10, 5);
      s.limb([-0.07, 1.6, 0.17], [0.07, 1.6, 0.17], 0.06, 0.06, k.trim, H, 7, 0.3);
    }
  }
  item(s, hold, b + ITEM);
}

/** Wajah dan detail kecil. */
function face(s: Shape, k: Look, b: number): void {
  const H = { bone: b + B.head };
  for (const side of [1, -1]) {
    s.ball([side * 0.05, 1.51, 0.136], [0.017, 0.008, 0.01], INKY, H, 6, 4);
    s.box([side * 0.052, 1.537, 0.136], [0.042, 0.007, 0.012], k.kind === "kakek" ? "#97938c" : INKY, { ...H, rot: [0, side * 0.35, side * -0.12] });
  }
  s.ball([0, 1.468, 0.152], [0.017, 0.024, 0.02], k.skin, H, 5, 4);
  s.box([0, 1.425, 0.139], [0.045, 0.008, 0.01], "#6b3a30", H);
  if (k.kind === "kakek") s.box([0, 1.445, 0.146], [0.07, 0.016, 0.014], "#a9a6a0", H);
}

/** Barang di tangan. Titik nol = genggaman, sumbu +y = arah barang. */
function item(s: Shape, hold: Hold, bone: number): void {
  const o = { bone };
  if (hold === "payung") {
    s.limb([0, -0.1, 0], [0, 0.78, 0], 0.009, 0.008, "#a9abae", o, 5);
    const tints = ["#8a3f38", "#c2baa8"];
    s.add(new THREE.ConeGeometry(0.62, 0.24, 10, 1, true).toNonIndexed(), new THREE.Matrix4().makeTranslation(0, 0.68, 0), tints[0], { ...o, shade: (x, _y, z) => tints[Math.floor((Math.atan2(z, x) / Math.PI + 1) * 5) % 2] });
    // Bagian dalam payung, sisi baliknya.
    const under = new THREE.ConeGeometry(0.62, 0.22, 10, 1, true);
    under.setIndex([...under.getIndex()!.array].reverse());
    s.add(under, new THREE.Matrix4().makeTranslation(0, 0.665, 0), "#5e302c", o);
  } else if (hold === "hp") s.box([0, 0.03, 0.012], [0.075, 0.15, 0.012], "#22242a", o);
  else if (hold === "kopi") {
    s.tube([0, 0.02, 0.01], 0.03, 0.036, 0.09, 1, "#d6d3ca", o, 8);
    s.tube([0, 0.062, 0.01], 0.03, 0.03, 0.01, 1, "#5a3420", o, 8);
  } else if (hold === "mangkuk") {
    s.tube([0, 0.0, 0.02], 0.045, 0.085, 0.07, 1, "#d6d3ca", o, 10);
    s.tube([0, 0.034, 0.02], 0.07, 0.074, 0.012, 1, "#c9a05a", o, 10);
  } else if (hold === "joran") {
    s.limb([0, -0.3, 0], [0, 2.1, 0], 0.014, 0.005, "#c9a24b", o, 6);
    s.tube([0, -0.02, 0], 0.02, 0.02, 0.2, 1, "#26282e", o, 7);
  } else if (hold === "sendok") {
    s.limb([0, 0.1, 0], [0, -0.32, 0], 0.009, 0.009, "#c9ced1", o, 5);
    s.ball([0, -0.34, 0.01], [0.05, 0.025, 0.05], "#c9ced1", o, 7, 4);
  } else if (hold === "kresek") {
    s.limb([0, -0.04, 0], [0, -0.16, 0], 0.02, 0.05, "#a8605a", o, 6);
    s.ball([0, -0.24, 0], [0.09, 0.11, 0.07], "#a8605a", o, 8, 5);
  } else if (hold === "kartu") for (const a of [-0.35, 0, 0.35]) s.box([a * -0.14, 0.05, 0.012 + a * 0.01], [0.045, 0.085, 0.006], a ? "#d6d3ca" : "#cbb987", { ...o, rot: [0, 0, a] });
}

const NONE = new THREE.Matrix4();

// ---------- Gerak ----------

const UP = new THREE.Vector3(0, 1, 0);
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const e1 = new THREE.Euler();
const toChest = new THREE.Matrix4(), chestAt = new THREE.Matrix4();
/** Panjang satu putaran langkah, meter. */
const STRIDE = 1.09;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const beat = (t: number, every: number, last: number): number => {
  const k = ((t % every) + every) % every;
  return THREE.MathUtils.smoothstep(k, 0, 0.5) * (1 - THREE.MathUtils.smoothstep(k, last, last + 0.5));
};

class Person {
  readonly root = new THREE.Object3D();
  readonly bones: THREE.Bone[] = [];
  private readonly hand = [new THREE.Vector3(), new THREE.Vector3()];
  private readonly grip = new THREE.Vector3();
  private turn = 0;
  private hello = 0;
  private near = false;
  /** Seberapa penuh langkahnya, 0 saat berhenti di ujung jalan. */
  private gait = 0;
  private walked = 0;

  constructor(readonly seat: Seat, private readonly seed: number) {
    for (let i = 0; i < BONES; i++) {
      const b = new THREE.Bone();
      b.position.set(...REST[i]);
      this.bones.push(b);
      (i ? this.bones[PARENT[i]] : this.root).add(b);
    }
    const held = new THREE.Bone();
    this.bones.push(held);
    this.root.add(held);
    this.root.updateMatrixWorld(true);
  }

  /** Bolak-balik di satu ruas trotoar, berhenti sebentar di ujungnya. */
  private stroll(w: Walk, t: number): void {
    const REST_S = 5;
    const len = w.to - w.from;
    const leg = len / w.pace + REST_S;
    const k = (((t + w.phase * leg * 2) % (leg * 2)) + leg * 2) % (leg * 2);
    const back = k >= leg;
    const at = Math.min(len, (back ? k - leg : k) * w.pace);
    const idle = Math.max(0, (back ? k - leg : k) - len / w.pace);
    const s = back ? w.to - at : w.from + at;
    const d = w.side * (walkEdge(s, w.side) + w.offset);
    const p = toWorld(s, d);
    const top = kerbTop(s);
    this.gait = Math.min(1, idle ? 1 - Math.min(1, idle * 3) : at / w.pace * 3);
    this.walked = at;
    const swing = THREE.MathUtils.smoothstep(idle, REST_S - 1.4, REST_S) * Math.PI * w.side;
    this.root.position.set(p.x, lerp(top, lerp(top, KERB, 0.3), (w.offset - 0.3) / 2.1), p.z);
    this.root.rotation.y = headingAt(s) + (back ? Math.PI : 0) + swing;
  }

  update(dt: number, t: number, people: readonly { x: number; z: number }[]): void {
    const { seat, seed, bones, hand } = this;
    const { hold, act } = seat;
    if (seat.walk) this.stroll(seat.walk, t);
    else {
      this.root.position.set(seat.x, seat.y, seat.z);
      this.root.rotation.y = seat.yaw;
    }
    const clock = t + seed * 7.3;
    const breath = Math.sin(clock * 1.7) * 0.5;

    // Menoleh ke pemain yang mendekat dan melambai sekali.
    let best = 6.5;
    let look = Math.sin(clock * 0.23) * 0.35 + Math.sin(clock * 0.61) * 0.12;
    let seen = false;
    for (const p of people) {
      const away = Math.hypot(p.x - this.root.position.x, p.z - this.root.position.z);
      if (away >= best) continue;
      best = away;
      const a = wrap(Math.atan2(p.x - this.root.position.x, p.z - this.root.position.z) - this.root.rotation.y);
      seen = Math.abs(a) < 2;
      if (seen) look = THREE.MathUtils.clamp(a, -1.15, 1.15);
    }
    if (seen && !this.near && seed % 1 < 0.6) this.hello = 1.9;
    this.near = seen;
    this.hello = Math.max(0, this.hello - dt);
    this.turn += (look - this.turn) * (1 - Math.exp(-dt * 4));
    const busy = !seen && (hold === "hp" || hold === "kartu" || hold === "mangkuk" || hold === "sendok");

    // Pinggul, badan, dan kaki. Kaki dalam ruang akar.
    let hipY = 0.85, hipZ = 0, lean = 0.02, knee = 0.12;
    const feet: [P3, P3] = [[0.1, 0, 0.03], [-0.1, 0, -0.02]];
    if (act === "jalan") {
      const u = this.walked / STRIDE;
      const step = (o: number): P3 => {
        const c = (u + o) % 1;
        const swing = (c - 0.55) / 0.45;
        const z = c < 0.55 ? lerp(0.3, -0.3, c / 0.55) : lerp(-0.3, 0.3, THREE.MathUtils.smoothstep(swing, 0, 1));
        return [0, c < 0.55 ? 0 : Math.sin(swing * Math.PI) * 0.1 * this.gait, z * this.gait];
      };
      const a = step(0), c = step(0.5);
      feet[0] = [0.085, a[1], a[2] + 0.02];
      feet[1] = [-0.085, c[1], c[2] + 0.02];
      hipY = lerp(0.855, 0.805 + Math.cos(u * Math.PI * 4) * 0.014, this.gait);
      lean = 0.05 * this.gait;
    } else if (act === "duduk") {
      hipY = seat.seat + 0.1;
      lean = 0.1;
      feet[0] = [0.12, 0, 0.4];
      feet[1] = [-0.11, 0, 0.36 + Math.max(0, Math.sin(clock * 0.4)) * 0.06];
    } else if (act === "sila") {
      hipY = 0.11;
      lean = 0.14;
      knee = 2.4;
      feet[0] = [-0.14, -0.01, 0.3];
      feet[1] = [0.14, 0.02, 0.24];
    } else if (act === "jongkok") {
      hipY = 0.3;
      hipZ = -0.12;
      lean = 0.5;
      knee = 0.45;
      feet[0] = [0.14, 0, 0.1];
      feet[1] = [-0.14, 0, 0.08];
    } else hipZ = Math.sin(clock * 0.5) * 0.012;

    const [hips, chest, head] = bones;
    hips.position.set(act === "berdiri" ? Math.sin(clock * 0.37) * 0.02 : 0, hipY, hipZ);
    hips.rotation.set(act === "duduk" || act === "sila" ? -0.04 : 0, 0, 0);
    chest.rotation.set(lean + breath * 0.012, this.turn * 0.25, 0, "YXZ");
    head.rotation.set((busy ? 0.42 : 0.02 + Math.sin(clock * 0.9) * 0.04) - lean * 0.6, this.turn * (busy ? 0.15 : 0.75), Math.sin(clock * 0.7) * 0.03, "YXZ");

    this.hands(act, hold, clock, seen);

    hips.updateMatrix();
    chest.updateMatrix();
    q1.copy(hips.quaternion).invert();
    for (const i of [0, 1]) {
      const side = i ? -1 : 1;
      const [thigh, shin, foot] = i ? [bones[B.thighR], bones[B.shinR], bones[B.footR]] : [bones[B.thighL], bones[B.shinL], bones[B.footL]];
      v1.set(...feet[i]).sub(hips.position).applyQuaternion(q1);
      v1.y += ANKLE;
      v2.set(side * knee, 0.15, 1);
      reach(thigh, shin, v1, v2, THIGH, SHIN, 1);
      foot.quaternion.copy(q2.copy(hips.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert());
      v1.copy(hand[i]);
      v2.set(side * 0.35, -0.6, -0.55);
      reach(i ? bones[B.armR] : bones[B.armL], i ? bones[B.foreR] : bones[B.foreL], v1, v2, UPPER, FORE, -1);
    }
    // Barang mengikuti genggaman, arahnya sudah diisi oleh hands().
    chestAt.multiplyMatrices(hips.matrix, chest.matrix);
    bones[ITEM].position.copy(this.grip).applyMatrix4(chestAt);
    this.root.updateMatrixWorld(true);
  }

  /** Tangan dan genggaman dalam ruang dada: bahu di (±0,165, 0,29, 0). */
  private hands(act: Act, hold: Hold, t: number, seen: boolean): void {
    const [l, r] = this.hand;
    const { grip, seed } = this;
    const held = this.bones[ITEM].quaternion.identity();
    const low = act === "duduk" || act === "sila" || act === "jongkok";
    const swing = act === "jalan" ? Math.sin((this.walked / STRIDE) * Math.PI * 2 + 1.1) * 0.17 * this.gait : 0;
    if (low) {
      l.set(0.13, -0.02, 0.3);
      r.set(-0.13, -0.03, 0.29);
    } else {
      l.set(0.215, -0.16, 0.05 - swing);
      r.set(-0.215, -0.16, 0.05 + swing);
    }
    // Bercerita sambil menggerakkan tangan kiri.
    const tell = beat(t, 7 + (seed % 1) * 4, 3) * (hold === "hp" || hold === "kartu" ? 0 : 1);
    if (act !== "jalan" && tell > 0) l.lerp(v1.set(0.17 + Math.sin(t * 3.1) * 0.05, 0.08 + Math.sin(t * 4.3) * 0.05, 0.3), tell);

    if (hold === "payung") {
      r.set(-0.12, 0.14 + Math.sin(t * 2.2) * 0.008, 0.22);
      grip.set(-0.12, 0.17, 0.25);
      held.setFromEuler(e1.set(-0.05, 0, 0.05));
    } else if (hold === "hp" || hold === "kartu") {
      l.set(0.045, 0.02, 0.27);
      r.set(-0.045 + (hold === "kartu" ? beat(t, 6, 0.5) * -0.12 : Math.sin(t * 5) * 0.004), 0.02 - (hold === "kartu" ? beat(t, 6, 0.5) * 0.12 : 0), 0.27);
      grip.set(0, 0.07, 0.31);
      held.setFromEuler(e1.set(-0.55, 0, 0));
    } else if (hold === "kopi") {
      const sip = beat(t, 10, 1.3);
      r.set(lerp(-0.12, -0.05, sip), lerp(0.0, 0.33, sip), lerp(0.27, 0.17, sip));
      grip.copy(r).add(v1.set(0.03, 0.045, 0.04));
      held.setFromEuler(e1.set(-0.7 * sip, 0, 0));
    } else if (hold === "mangkuk") {
      const bite = Math.max(0, Math.sin(t * 2.4)) ** 0.7;
      l.set(0.06, 0.1, 0.25);
      r.set(-0.04, lerp(0.15, 0.31, bite), lerp(0.27, 0.19, bite));
      grip.set(0.03, 0.15, 0.28);
    } else if (hold === "joran") {
      const tug = beat(t, 13, 0.8);
      r.set(-0.09, -0.02, 0.24);
      l.set(0.03, 0.03, 0.36);
      grip.set(-0.04, 0.02, 0.3);
      held.setFromUnitVectors(UP, v1.set(0, 0.42 + tug * 0.5 + Math.sin(t * 1.3) * 0.02, 1).normalize());
    } else if (hold === "sendok") {
      r.set(-0.12 + Math.cos(t * 3) * 0.05, 0.16, 0.3 + Math.sin(t * 3) * 0.05);
      grip.copy(r).add(v1.set(0, 0.0, 0.05));
      held.setFromEuler(e1.set(Math.sin(t * 3) * 0.15 - 0.2, 0, Math.cos(t * 3) * 0.15));
    } else if (hold === "kresek") grip.copy(r).add(v1.set(0, -0.07, 0.01));

    const both = hold === "joran" || hold === "mangkuk";
    if (this.hello > 0 && seen && !both) {
      const k = Math.min(1, this.hello * 3, (1.9 - this.hello) * 4);
      l.lerp(v1.set(0.3 + Math.sin(t * 11) * 0.07, 0.6, 0.12), k);
    }
  }
}

// ---------- Rombongan ----------

/** Titik dan arah di dalam kerangka jalan, sama dengan Builder.at. */
class Place {
  readonly yaw: number;
  private readonly at: { x: number; z: number };
  constructor(s: number, d: number, turn: number) {
    this.at = toWorld(s, d);
    this.yaw = headingAt(s) + turn;
  }
  seat(act: Act, hold: Hold, kind: Kind, x: number, y: number, z: number, face = 0, seat = 0): Seat {
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    return { act, hold, kind, x: this.at.x + cos * x + sin * z, y, z: this.at.z - sin * x + cos * z, yaw: this.yaw + face, seat };
  }
}

type Extra = (s: Shape, o: { bone: number }) => void;
/** Kursi plastik di bawah orang yang duduk di tempat tanpa bangku. */
const stool = (h: number, tint: string): Extra => (s, o) => {
  s.box([0, h - 0.02, 0], [0.34, 0.04, 0.34], tint, o);
  for (const x of [-0.13, 0.13]) for (const z of [-0.13, 0.13]) s.box([x, h / 2, z], [0.04, h, 0.04], tint, o);
};

class Crowd {
  readonly center = new THREE.Vector3();
  private readonly mesh: THREE.SkinnedMesh;
  private readonly people: Person[];
  private readonly reach: number;

  constructor(scene: THREE.Scene, seats: readonly Seat[], seed: number, extras: readonly (Extra | null)[] = []) {
    const rng = mulberry(4001 * (seed + 1));
    this.people = seats.map((q, i) => new Person(q, seed * 1.37 + i * 2.71 + rng()));
    const looks = seats.map((q) => lookOf(q.kind, rng));
    const shape = new Shape();
    const bones: THREE.Bone[] = [];
    const frames: THREE.Bone[] = [];
    this.people.forEach((p, i) => {
      body(shape, looks[i], bones.length, seats[i].hold);
      bones.push(...p.bones);
    });
    extras.forEach((draw, i) => {
      if (!draw) return;
      const frame = new THREE.Bone();
      frame.position.set(seats[i].x, seats[i].y, seats[i].z);
      frame.rotation.y = seats[i].yaw;
      draw(shape, { bone: bones.length });
      bones.push(frame);
      frames.push(frame);
    });
    looks.forEach((k, i) => face(shape, k, i * PER));
    const inverses = bones.map((b) => (frames.includes(b) ? new THREE.Matrix4() : b.matrixWorld.clone().invert()));
    for (const f of frames) f.updateMatrixWorld(true);

    const geometry = shape.geometry();
    const skeleton = new THREE.Skeleton(bones, inverses);
    // Kerangka tidak dimasukkan ke adegan, jadi yang jauh tidak ikut dihitung.
    this.mesh = new THREE.SkinnedMesh(geometry, solid);
    this.mesh.bind(skeleton, new THREE.Matrix4());
    this.mesh.matrixAutoUpdate = false;
    this.mesh.boundingSphere = new THREE.Sphere();
    scene.add(this.mesh);
    for (const p of this.people) {
      p.bones[B.head].scale.setScalar(HEAD_SCALE);
      p.update(0, 0, []);
    }
    const box = new THREE.Box3();
    for (const p of this.people) {
      const w = p.seat.walk;
      if (!w) box.expandByPoint(p.root.position);
      else for (let s = w.from; s <= w.to; s += 6) {
        const at = toWorld(s, w.side * walkEdge(s, w.side));
        box.expandByPoint(v1.set(at.x, KERB, at.z));
      }
    }
    box.getCenter(this.center);
    this.reach = box.getSize(v1).length() / 2 + 2.5;
    this.mesh.boundingSphere!.set(this.center, this.reach);
  }

  update(dt: number, t: number, eye: THREE.Vector3, people: readonly { x: number; z: number }[], sight: number): void {
    const away = Math.hypot(eye.x - this.center.x, eye.z - this.center.z) - this.reach;
    this.mesh.visible = away < sight;
    if (!this.mesh.visible) return;
    for (const p of this.people) p.update(dt, t, people);
  }
}

// ---------- Siapa ada di mana ----------

const WALKS: readonly (readonly [-1 | 1, number, number, number, number])[] = [
  // sisi, dari, sampai, jumlah orang, jarak dari tepi jalan
  [1, 14, 92, 3, 0.95], [1, 96, 178, 2, 0.95], [1, 212, 318, 3, 0.95],
  [-1, 58, 112, 2, 1.15], [-1, 124, 158, 1, 1.15], [-1, 192, 322, 3, 1.15],
  [-1, 582, 670, 3, 1.5], [-1, 710, 790, 2, 1.5], [-1, 796, 866, 2, 1.5], [-1, 906, 1004, 3, 1.5],
  [1, 590, 690, 2, 1.5], [1, 694, 790, 3, 1.5], [1, 796, 900, 2, 1.5], [1, 904, 1000, 2, 1.5]
];
const WALKERS: readonly (readonly [Kind, Hold])[] = [["ibu", "payung"], ["pekerja", "kresek"], ["mbak", "payung"], ["mas", "hp"], ["bapak", "payung"], ["mas", "kresek"], ["ibu", "kresek"], ["pekerja", "payung"]];
const SITTERS: readonly (readonly [Kind, Act, Hold])[] = [["bapak", "duduk", "kopi"], ["ibu", "berdiri", ""], ["kakek", "duduk", "kopi"], ["mas", "jongkok", ""], ["mbak", "berdiri", "hp"], ["ibu", "duduk", "hp"]];

/** Tinggi atap mobil dari jalan, urut CAR_STYLES. */
const ROOF = [1.86, 1.72, 1.62, 1.88, 1.82];

const SIGHT: Record<Quality, number> = { rendah: 38, sedang: 56, tinggi: 72 };

export interface Warga {
  update(dt: number, eye: THREE.Vector3, people: readonly { x: number; z: number }[]): void;
  setQuality(q: Quality): void;
}

export function createWarga(scene: THREE.Scene, porches: readonly Porch[], quality: Quality): Warga {
  const crowds: Crowd[] = [];
  const add = (seats: readonly Seat[], extras?: readonly (Extra | null)[]): void => { crowds.push(new Crowd(scene, seats, crowds.length, extras)); };
  const q = Math.PI / 2;

  // Warung tenda dan gerobak mie ayam di Pos Siaga.
  const tent = new Place(-16, -(walkEdge(-16, -1) + 3.1), -q);
  const cart = new Place(-20.4, -8.2, -q - 0.4);
  add([
    tent.seat("duduk", "mangkuk", "mas", -1.35, KERB, 1.5, Math.PI, 0.45),
    tent.seat("duduk", "kopi", "bapak", -0.2, KERB, 1.5, Math.PI, 0.45),
    tent.seat("duduk", "mangkuk", "pekerja", 1.25, KERB, 1.5, Math.PI, 0.45),
    tent.seat("berdiri", "sendok", "ibu", 0.9, KERB, -0.25),
    cart.seat("berdiri", "sendok", "mas", 0.42, KERB, -0.72),
    cart.seat("berdiri", "", "mbak", -0.35, KERB, 1.0, Math.PI)
  ]);
  // Main gaple di pos ronda.
  const post = new Place(-20, walkEdge(-20, 1) + 2.4, q);
  add([
    post.seat("sila", "kartu", "bapak", -0.75, KERB + 0.5, 0.1, q),
    post.seat("sila", "kartu", "kakek", 0.6, KERB + 0.5, 0.1, -q),
    post.seat("duduk", "kopi", "mas", 1.15, KERB, 1.42, 0, 0.5)
  ]);
  // Penjaga gerobak penyeberangan.
  add([new Place(50.2, -(walkEdge(50.2, -1) + 1.2), -q).seat("berdiri", "", "pekerja", 0, KERB, 0)]);
  // Memancing dari teras, ditemani kopi.
  const porch = new Place(118, -(walkEdge(118, -1) + 1.15), -q);
  add([
    porch.seat("duduk", "joran", "bapak", 0.5, KERB + 0.32, 0.5, 0, 0.3),
    porch.seat("duduk", "kopi", "kakek", -0.95, KERB + 0.32, -0.3, 0.3, 0.43)
  ], [stool(0.3, "#2f86ff"), null]);
  // Teras pos ronda, tempat singgah pertama.
  const guard = new Place(SAFE_POSTS[1].s, -(walkEdge(SAFE_POSTS[1].s, -1) + 1.6), -q);
  add([
    guard.seat("duduk", "kopi", "bapak", -1.5, KERB, -0.12, 0.25, 0.41),
    guard.seat("duduk", "", "kakek", -0.6, KERB, -0.12, -0.35, 0.41),
    guard.seat("sila", "hp", "mas", 1.3, KERB + 0.41, -0.5)
  ]);
  // Nongkrong di depan minimarket.
  for (const [s, side, back] of [[196, 1, 4.6], [612, -1, 5], [842, 1, 5]] as const) {
    const shop = new Place(s, side * (walkEdge(s, side) + back), side * q);
    const y = KERB + 0.2;
    add([
      shop.seat("duduk", "kopi", "mas", -5.35, y, 1.5, q, 0.42), shop.seat("duduk", "hp", "mbak", -3.85, y, 1.5, -q, 0.42),
      shop.seat("duduk", "kopi", "pekerja", 3.85, y, 1.5, q, 0.42), shop.seat("berdiri", "hp", "mas", 1.6, y, 0.7, 0.5)
    ], [stool(0.42, "#ff5d73"), stool(0.42, "#ff5d73"), stool(0.42, "#35b6d0"), null]);
  }
  // Penunggu halte.
  for (const p of [SAFE_POSTS[4], SAFE_POSTS[5]]) {
    const stop = new Place(p.s, -(walkEdge(p.s, -1) + 1.4), -q);
    const y = kerbTop(p.s) + 0.2;
    add([
      stop.seat("duduk", "hp", "mbak", -3.4, y, -0.62, 0, 0.46), stop.seat("duduk", "", "bapak", -2.6, y, -0.62, 0.3, 0.46),
      stop.seat("duduk", "kopi", "pekerja", 2.9, y, -0.62, 0, 0.46), stop.seat("berdiri", "kresek", "ibu", 4.6, y, 0.2, 0.7)
    ]);
  }
  // Orang yang terjebak macet. Sopirnya duduk di atap mobil, jadi tidak berdiri di jalur kendaraan.
  const roof = (o: Obstacle): { car: Place; y: number } => ({ car: new Place(o.s, o.d, o.turn), y: -baseDepth(o.s, o.d) + ROOF[o.gaya ?? 0] });
  // Atap yang dicapai lewat papan adalah jalur pemain.
  const runway = (o: Obstacle): boolean => RAMPS.some((r) => Math.abs(o.d - r.d) < 0.5 && o.s > r.s && o.s - r.s < 30);
  const jam = OBSTACLES.filter((o) => o.macet && !runway(o));
  for (const [from, to] of [[300, 345], [600, 635]] as const) {
    const [front, ...rest] = jam.filter((o) => o.s > from && o.s < to && ROOF[o.gaya ?? 0] > 1.7);
    const last = rest.at(-1);
    if (!front || !last) continue;
    const [a, b] = [roof(front), roof(last)];
    add([a.car.seat("sila", "kopi", "bapak", 0, a.y, -0.5, 0.3), b.car.seat("sila", "hp", "mas", 0.1, b.y, -0.7, -0.5)]);
  }
  // Sopir antrean Rasuna Said menunggu di trotoar.
  const curb = new Place(816, -(walkEdge(816, -1) + 0.75), -q);
  add([curb.seat("berdiri", "kopi", "bapak", -0.4, kerbTop(816), 0, 0.5), curb.seat("berdiri", "hp", "mas", 0.45, kerbTop(816), 0.05, -0.5)]);
  // Posko di flyover dan pemilik mobil yang menunggu surut.
  const posko = new Place(1058, 3.2, Math.PI);
  const dry = (s: number, d: number): number => -baseDepth(s, d);
  add([
    posko.seat("berdiri", "", "pekerja", -0.6, dry(1058, 3), -0.6), posko.seat("berdiri", "kopi", "ibu", 0.7, dry(1058, 3), -0.7, 0.3),
    new Place(1055.6, -4.2, 0).seat("berdiri", "payung", "bapak", 0, dry(1055.6, -4.2), 0, -1.2)
  ]);
  // Warga di teras rumahnya, digabung per ruas 45 m.
  const rows = new Map<string, Porch[]>();
  for (const p of porches) {
    const key = `${Math.round(p.x / 45)},${Math.round(p.z / 45)}`;
    rows.set(key, [...(rows.get(key) ?? []), p]);
  }
  let turn = 0;
  for (const row of rows.values()) {
    const seats = row.map((p): Seat => {
      const [kind, act, hold] = SITTERS[turn++ % SITTERS.length];
      return { kind, act, hold, ...p, seat: act === "duduk" ? 0.42 : 0 };
    });
    add(seats, seats.map((k) => (k.act === "duduk" ? stool(0.42, "#ffb52e") : null)));
  }
  // Orang lewat.
  let next = 0;
  for (const [side, from, to, count, offset] of WALKS) {
    add(Array.from({ length: count }, (_, i): Seat => {
      const [kind, hold] = WALKERS[next++ % WALKERS.length];
      const pace = kind === "bapak" ? 0.95 : 1.15 + ((next * 0.37) % 0.35);
      return { act: "jalan", hold, kind, x: 0, y: 0, z: 0, yaw: 0, seat: 0, walk: { side, from, to, pace, offset: offset + (i % 2) * 0.12, phase: (i + 0.31 * next) / count } };
    }));
  }

  let sight = SIGHT[quality];
  return {
    update(dt, eye, people) {
      const t = (Date.now() / 1000) % 86_400;
      for (const c of crowds) c.update(dt, t, eye, people, sight);
    },
    setQuality(k) { sight = SIGHT[k]; }
  };
}
