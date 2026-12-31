// Memotret model 3D menjadi gambar 2D untuk klien. Dijalankan dari dev/foto.html, hasilnya di client/gambar/.
import * as THREE from "three";
import { CAR_STYLES, COLORS, MOTOR_STYLES, styleFor, STYLES, VEHICLE_TYPES, type ItemKind, type VehicleType } from "../shared/config.ts";
import { RUPA_BAJAJ } from "./bajaj.ts";
import { DAGANG, TULISAN, type Dagang } from "./dagang.ts";
import { bahan, langitSenja } from "./studio.ts";
import { ENGKOL, RUPA_SEPEDA } from "./sepeda.ts";
import { BUS_SEDANG, RUPA_TRUK } from "./truk.ts";
import { makeAvatar, SEAT } from "./world/avatar.ts";
import { surface } from "./world/bahan.ts";
import { modelOf } from "./world/models.ts";
import { makeItem, propMaterial, Shape, trashShape } from "./world/props.ts";
import type { AvatarAct, AvatarPose, Expression } from "./world/tipe.ts";
import { makeVehicle } from "./world/vehicles.ts";
import { Crowd, type Hold, type Kind, type Seat } from "./world/warga.ts";

/** Garis basah di bahan bangunan ada di dekat y = 0, jadi semua model difoto setinggi ini. */
const LIFT = 6;
/** Kamera game setinggi ini, jadi atap mobil dan jok motor ikut terlihat. */
const EYE = 2.3;
const RAPAT = 2.5;
/** Nomor taksi di CAR_STYLES. */
const TAKSI = 7;

/** Sesudah delapan nilai petak, setiap pasangan x dan y adalah letak lampu dari sudut kiri atas. */
export type Sel = readonly [number, number, number, number, number, number, number, number, ...number[]];
interface Bidikan {
  nama: string;
  benda: THREE.Object3D;
  /** Arah hadap benda dikurangi arah pandang kamera. 0 = terlihat dari belakang. */
  sudut: number;
  /** Jarak kamera ke bidang muka benda, dan bidang itu dari tengah benda. */
  jauh: number;
  muka?: number;
  ppm: number;
  /** Bentangan yang difoto dari jangkarnya, meter: kiri kanan dan ke atas. */
  lebar: number;
  atas: number;
  mata?: number;
  pusat?: THREE.Vector3;
  arah?: number;
}

const POSE: AvatarPose = { act: "naik", riding: "motor", speed: 7, steer: 0, air: 0, depth: 0, expression: "biasa", talking: false, flair: 0, wave: 0, wind: 0.3, ghost: 0 };
const lampu = new THREE.MeshBasicMaterial({ vertexColors: true });
const solid = surface({ side: THREE.DoubleSide });

const kanvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  return [c, g];
};

export class Studio {
  private readonly renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  private readonly scene = new THREE.Scene();
  private readonly sun = new THREE.DirectionalLight("#ffe3cc", 2.1);
  private readonly isi = new THREE.DirectionalLight("#fff0df", 1.65);
  private readonly rim = new THREE.DirectionalLight("#d5e5ff", 3.2);
  private readonly camera = new THREE.PerspectiveCamera();

  constructor() {
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 20 });
    this.sun.shadow.camera.updateProjectionMatrix();
    this.sun.shadow.normalBias = 0.006;
    this.sun.shadow.bias = -0.0002;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.setClearColor(0, 0);
    this.scene.add(new THREE.HemisphereLight("#dfe5f2", "#584d49", 1.25), this.sun, this.sun.target, this.rim, this.isi);
    this.isi.target = this.sun.target;
    this.rim.target = this.sun.target;
    this.camera.matrixAutoUpdate = false;
    this.scene.environment = langitSenja(this.renderer);
    this.scene.environmentIntensity = 0.62;
  }

  /** Bidang gambar tetap tegak lurus tanah, sama seperti kamera game, jadi garis tegak tidak miring. */
  foto(b: Bidikan): { gambar: HTMLCanvasElement; ax: number; ay: number; rem: number[] } {
    const { camera, renderer, scene } = this;
    const muka = b.muka ?? 0;
    const pusat = b.pusat ?? new THREE.Vector3(0, LIFT, 0);
    const mata = b.mata ?? EYE;
    const yaw = (b.arah ?? 0) - b.sudut;
    const bawah = -0.35;
    const w = Math.ceil(b.lebar * 2 * b.ppm);
    const h = Math.ceil((b.atas - bawah) * b.ppm);
    const near = 0.2;
    const k = near / b.jauh;
    camera.projectionMatrix.makePerspective(-b.lebar * k, b.lebar * k, (b.atas - mata) * k, (bawah - mata) * k, near, 80);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const far = b.jauh + muka;
    camera.position.set(pusat.x - Math.sin(yaw) * far, pusat.y + mata, pusat.z - Math.cos(yaw) * far);
    camera.rotation.set(0, yaw + Math.PI, 0);
    camera.updateMatrix();
    camera.updateMatrixWorld(true);
    this.sun.position.set(pusat.x - Math.cos(yaw) * 7 - Math.sin(yaw) * 3, pusat.y + 8, pusat.z + Math.sin(yaw) * 7 - Math.cos(yaw) * 3);
    this.rim.position.set(pusat.x + Math.cos(yaw) * 4 + Math.sin(yaw) * 6, pusat.y + 3, pusat.z - Math.sin(yaw) * 4 + Math.cos(yaw) * 6);
    this.isi.position.set(pusat.x - Math.sin(yaw) * 6, pusat.y + 1.4, pusat.z - Math.cos(yaw) * 6);
    this.isi.intensity = b.nama.startsWith("wajah:") ? 1.6 : 0.9;
    this.sun.target.position.copy(pusat);
    renderer.setSize(w * RAPAT, h * RAPAT, false);
    bahan(b.benda);
    scene.add(b.benda);
    renderer.render(scene, camera);
    scene.remove(b.benda);
    const [utuh, g] = kanvas(w, h);
    g.drawImage(renderer.domElement, 0, 0, w, h);
    const isi = g.getImageData(0, 0, w, h).data;
    let [x0, y0, x1, y1] = [w, h, 0, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (isi[(y * w + x) * 4 + 3] < 10) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
    }
    if (x1 <= x0) throw new Error(`Gambar ${b.nama} kosong`);
    const [gambar, p] = kanvas(x1 - x0, y1 - y0);
    p.drawImage(utuh, -x0, -y0);
    const rem: number[] = [];
    b.benda.traverse((o) => {
      if (o.name !== "rem") return;
      const p = o.getWorldPosition(new THREE.Vector3()).project(camera);
      rem.push(Math.round((1 + p.x) * w / 2) - x0, Math.round((1 - p.y) * h / 2) - y0);
    });
    return { gambar, ax: b.lebar * b.ppm - x0, ay: b.atas * b.ppm - y0, rem };
  }

  dispose(): void {
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

/** Kendaraan dengan pengendaranya. `gerak` = detik jalannya gerakan tokoh. */
function naik(type: VehicleType, style: number, hex: string | null, steer: number, gerak = 0, pose: Partial<AvatarPose> = {}): THREE.Object3D {
  const all = new THREE.Group();
  const v = makeVehicle(type, style);
  v.root.position.y = LIFT;
  v.root.rotation.set(0, 0, type === "motor" ? steer * 0.3 : 0, "YXZ");
  if (v.steer) v.steer.rotation.y = steer * -0.3;
  if (type === "motor" || type === "suv") {
    const { tail: [x, y, z] } = modelOf<{ tail: number[] }>(`${type}:${style}`).data;
    v.root.add(pelat(type, style, y));
    if (type === "suv") v.root.add(pelat(type, style, y, true));
    for (const sisi of x === 0 ? [0] : [-1, 1]) {
      const titik = new THREE.Object3D();
      titik.name = "rem";
      titik.position.set(x * sisi, y, z + (type === "motor" ? -0.045 : 0.08));
      v.root.add(titik);
    }
  }
  if (type === "suv") v.root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial && o.material.transparent && !o.material.map) o.material = KACA_GELAP;
  });
  if (type === "suv" && style === TAKSI) for (const z of [-0.39, -0.17]) {
    const t = tulisan("TAKSI", "", 0.56, 0.15, "#1f3f6b", "#fff6dc", "Arial, sans-serif");
    t.position.set(0, 1.8, z);
    t.rotation.y = z < -0.28 ? Math.PI : 0;
    v.root.add(t);
  }
  v.root.updateMatrixWorld(true);
  all.add(v.root);
  if (!hex) return all;
  const a = makeAvatar(hex);
  a.root.position.copy(v.root.localToWorld(new THREE.Vector3(...SEAT[type])));
  a.root.quaternion.copy(v.root.quaternion);
  const p: AvatarPose = { ...POSE, riding: type, steer, ...pose };
  if (type === "motor") {
    const { grip, seat } = modelOf<{ grip: [number, number]; seat: [number, number] }>(`motor:${style}`).data;
    p.grip = grip;
    p.seat = seat;
  }
  for (let i = 0; i < 40; i++) a.update(p, 0, 0.6);
  for (let t = 0; t < 12; t++) a.update(p, gerak / 12, 0.6 + (gerak * (t + 1)) / 12);
  // Bayangan di bawah kaki digambar oleh klien.
  a.root.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry instanceof THREE.CircleGeometry) o.visible = false; });
  all.add(a.root);
  return all;
}

function orangBerdiri(hex: string, act: AvatarAct, expression: Expression, t = 0.4, potret = false): THREE.Object3D {
  const a = makeAvatar(hex);
  a.root.position.y = LIFT;
  for (let i = 0; i < 60; i++) a.update({ ...POSE, act, potret, speed: 0, expression, wind: 0.2 }, 0.05, t);
  return a.root;
}

const dari = (nama: string): THREE.Object3D => {
  const m = modelOf(nama);
  const g = new THREE.Group();
  g.position.y = LIFT;
  g.add(new THREE.Mesh(m.part("badan")!.geometry, solid));
  const nyala = m.part("lampu");
  if (nyala) g.add(new THREE.Mesh(nyala.geometry, lampu));
  return g;
};
// Huruf dan angka simetris tetap terbaca saat gambar belokan dicerminkan.
const NOMOR = ["H 1881 H", "A 8118 A", "M 8008 M", "H 1001 H", "A 888 A", "H 818 H", "M 1881 M", "A 8008 A"];
const PELAT_MOBIL = [[0.48, -2.38], [0.68, -2.147], [0.72, -2.15], [0.72, -2.23], [0.58, -2.13], [0.58, -2.13], [0.62, -1.84], [0.68, -2.147]];

const PELAT_DEPAN = [[0.51, 2.26], [0.36, 2.181], [0.52, 2.186], [0.36, 2.246], [0.46, 2.201], [0.46, 2.201], [0.5, 1.896], [0.36, 2.181]];

function pelat(type: "motor" | "suv", style: number, tinggiLampu: number, depan = false): THREE.Mesh {
  const motor = type === "motor";
  const [c, g] = kanvas(384, motor ? 152 : 112);
  g.fillStyle = "#16191e";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = !motor && [4, 5, TAKSI].includes(style) ? "#edb439" : "#deddd7";
  g.fillRect(9, 9, c.width - 18, c.height - 18);
  g.fillStyle = "#12141b";
  g.textAlign = "center";
  g.font = "bold 78px Arial";
  g.fillText(NOMOR[style], 192, 84, 330);
  if (motor) {
    g.font = "bold 38px Arial";
    g.fillText("08  80", 192, 128);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const ukuran = motor ? [0.25, 0.106] : [0.456, 0.14];
  const m = new THREE.Mesh(new THREE.PlaneGeometry(...ukuran), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  if (motor) {
    m.position.set(0, tinggiLampu - 0.14, -1.015);
    m.rotation.x = 0.24;
  } else {
    const [y, z] = (depan ? PELAT_DEPAN : PELAT_MOBIL)[style];
    m.position.set(0, y, z);
  }
  m.rotation.y = depan ? 0 : Math.PI;
  return m;
}

const KACA_GELAP = new THREE.MeshPhysicalMaterial({ color: "#374455", envMapIntensity: 1.55, roughness: 0.085, metalness: 0.42, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.68 });

/** Tulisan hias di kabin dan bak belakang. Kalimatnya karangan. */
function tulisan(teks: string, bawah: string, w: number, h: number, warna: string, tepi: string, huruf = '"Arial Black", Impact, sans-serif'): THREE.Mesh {
  const [c, g] = kanvas(512, Math.round((512 * h) / w));
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  const tulis = (t: string, y: number, besar: number): void => {
    g.font = `italic 900 ${besar}px ${huruf}`;
    g.font = `italic 900 ${Math.floor(besar * Math.min(1, 470 / g.measureText(t).width))}px ${huruf}`;
    g.lineWidth = besar * 0.2;
    g.strokeStyle = tepi;
    g.strokeText(t, 256, y);
    g.fillStyle = warna;
    g.fillText(t, 256, y);
  };
  tulis(teks, c.height * (bawah ? 0.36 : 0.52), c.height * (bawah ? 0.5 : 0.72));
  if (bawah) tulis(bawah, c.height * 0.8, c.height * 0.27);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true }));
}
function truk(v: number): THREE.Object3D {
  const g = dari(`truk:${v}`);
  const tempel = (m: THREE.Mesh, y: number, z: number, miring = 0, balik = false): void => {
    m.position.set(0, y, z);
    m.rotation.set(miring, balik ? Math.PI : 0, 0, "YXZ");
    g.add(m);
  };
  if (v === BUS_SEDANG) {
    tempel(tulisan("KUNINGAN", "", 1.1, 0.2, "#ffb43a", "#14181c"), 2.42, 2.93, -0.22);
    tempel(tulisan("KUNINGAN", "", 0.8, 0.16, "#ffb43a", "#14181c"), 2.36, -3.14, 0, true);
  } else if (v === 3) {
    tempel(tulisan("BISMILLAH", "", 1.5, 0.19, "#ffffff", "#8a2a10"), 2.12, 2.96, -0.3);
    tempel(tulisan("SABAR", "LINTAS KOTA", 1.2, 0.36, "#ffd84a", "#1d2130"), 1.42, 3.16);
    tempel(tulisan("PELAN BANG", "yang penting pulang", 1.9, 1.05, "#ffd84a", "#1d2130"), 1.83, -3.14, 0, true);
  }
  return g;
}

/** Penjual berdiri di belakang dagangannya. */
const PENJUAL: Record<Dagang, readonly [Kind, Hold, number, number]> = { bakso: ["mas", "sendok", 0.35, -0.72], siomay: ["bapak", "sendok", 0.3, -0.72], tahu: ["mas", "sendok", 0.4, -0.72], kopi: ["kakek", "kopi", 0.75, -0.2], jas: ["ibu", "", 0.02, -0.62] };
function dagang(v: Dagang, i: number): THREE.Object3D {
  const g = dari(`dagang:${v}`);
  for (const [teks, bawah, w, h, y, z, warna, tepi] of TULISAN[v]) {
    const t = tulisan(teks, bawah, w, h, warna, tepi);
    t.position.set(0, y, z);
    g.add(t);
  }
  const [kind, hold, x, z] = PENJUAL[v];
  const c = new Crowd(new THREE.Scene(), [{ act: "berdiri", hold, kind, x: 0, y: 0, z: 0, yaw: 0, seat: 0 }], i + 61);
  for (let k = 0; k < 30; k++) c.people[0].update(0.05, 1 + i, []);
  const orang = angkat(c.mesh);
  orang.position.set(x, 0, z);
  g.add(orang);
  return g;
}

/** Warga yang mendorong, dilihat dari belakang. `f` = kaki yang di depan. */
function pendorong(s: Shape, x: number, z: number, f: number, [baju, celana]: readonly [string, string]): void {
  const kulit = "#a8754f";
  const rambut = "#1c1815";
  s.limb([x, 1.0, z + 0.04], [x, 1.33, z + 0.24], 0.15, 0.165, baju);
  s.ball([x, 0.91, z], [0.175, 0.15, 0.16], celana, undefined, 24, 16);
  s.ball([x, 1.35, z + 0.25], [0.2, 0.1, 0.12], baju, undefined, 24, 16);
  s.limb([x, 1.38, z + 0.27], [x, 1.48, z + 0.33], 0.055, 0.055, kulit);
  s.ball([x, 1.58, z + 0.36], [0.095, 0.12, 0.11], kulit, undefined, 24, 16);
  s.ball([x, 1.62, z + 0.33], [0.108, 0.1, 0.12], rambut, undefined, 24, 16);
  for (const k of [-1, 1]) {
    const langkah = (k > 0 ? 1 : -1) * (f ? 1 : -1) * 0.2;
    s.limb([x + k * 0.19, 1.33, z + 0.25], [x + k * 0.27, 1.12, z + 0.42], 0.06, 0.05, baju);
    s.limb([x + k * 0.27, 1.12, z + 0.42], [x + k * 0.2, 1.02, z + 0.66], 0.045, 0.036, kulit);
    s.limb([x + k * 0.09, 0.88, z], [x + k * 0.1, 0.5, z + langkah + 0.06], 0.09, 0.062, celana);
    s.limb([x + k * 0.1, 0.5, z + langkah + 0.06], [x + k * 0.1, 0.08, z + langkah - 0.1], 0.055, 0.04, kulit);
    s.box([x + k * 0.1, 0.04, z + langkah - 0.05], [0.09, 0.05, 0.24], "#3b6ea8");
  }
}
const WARGA = [["#e6e2d8", "#33415c"], ["#2f3a4a", "#5a4a3a"], ["#2f6fb3", "#26282e"], ["#c9503f", "#3a4654"]] as const;
/** Ojek gerobak dengan dua pendorong. Motornya digambar klien di antara keduanya. */
function angkut(f: number): THREE.Object3D {
  const g = dari("angkut");
  const s = new Shape();
  pendorong(s, -0.58, -1.86, f, WARGA[0]);
  pendorong(s, 0.58, -1.86, 1 - f, WARGA[1]);
  g.add(new THREE.Mesh(s.geometry(), solid));
  return g;
}
function mendorong(v: number, f: number): THREE.Object3D {
  const g = new THREE.Group();
  g.position.y = LIFT;
  const s = new Shape();
  pendorong(s, 0, -0.3, f, WARGA[v]);
  g.add(new THREE.Mesh(s.geometry(), solid));
  return g;
}

const PESEPEDA = [["#2a2f3a", "#6fa8d6", "#e9edf0"], ["#c9d43a", "#2b3038", "#d2452f"], ["#7a4f8a", "#33506b", "#f0c23a"]] as const;
/** Pesepeda berjas hujan. `putar` = posisi engkol, 0..1. */
function pesepeda(v: number, putar: number): THREE.Object3D {
  const g = dari(`sepeda:${v}`);
  const s = new Shape();
  const [celana, jas, helm] = PESEPEDA[v];
  const kulit = "#a8754f";
  s.limb([0, 0.9, -0.2], [0, 1.3, 0.02], 0.15, 0.165, jas);
  s.ball([0, 0.9, -0.2], [0.17, 0.13, 0.15], celana, undefined, 24, 16);
  s.ball([0, 1.33, 0.03], [0.2, 0.1, 0.12], jas, undefined, 24, 16);
  s.limb([0, 1.36, 0.05], [0, 1.46, 0.09], 0.055, 0.055, kulit);
  s.ball([0, 1.55, 0.12], [0.095, 0.12, 0.11], kulit, undefined, 24, 16);
  s.ball([0, 1.61, 0.11], [0.125, 0.085, 0.155], helm, undefined, 24, 16);
  for (const x of [-1, 1]) {
    s.limb([x * 0.18, 1.32, 0.03], [x * 0.25, 1.12, 0.12], 0.06, 0.05, jas);
    s.limb([x * 0.25, 1.12, 0.12], [x * 0.24, 1.02, 0.27], 0.045, 0.035, jas);
    s.ball([x * 0.24, 1.01, 0.28], [0.04, 0.035, 0.045], kulit, undefined, 16, 10);
    const a = (putar + (x > 0 ? 0.5 : 0)) * Math.PI * 2;
    const kaki = [x * 0.11, ENGKOL.y + Math.cos(a) * ENGKOL.r + 0.04, ENGKOL.z + Math.sin(a) * ENGKOL.r + 0.02] as const;
    // Lutut dari dua ruas kaki sepanjang 0,42 m.
    const [dy, dz] = [kaki[1] - 0.88, kaki[2] + 0.16];
    const jarak = Math.hypot(dy, dz);
    const tekuk = Math.sqrt(Math.max(0, 0.42 ** 2 - (jarak / 2) ** 2));
    const lutut = [x * 0.13, 0.88 + dy / 2 + (dz / jarak) * tekuk, -0.16 + dz / 2 - (dy / jarak) * tekuk] as const;
    s.limb([x * 0.09, 0.88, -0.16], [...lutut], 0.085, 0.062, celana);
    s.limb([...lutut], [...kaki], 0.06, 0.042, celana);
    s.box([kaki[0], kaki[1] - 0.03, kaki[2] + 0.04], [0.08, 0.06, 0.22], "#22252a");
  }
  if (v === 0) s.box([0, 1.14, -0.24], [0.27, 0.36, 0.15], "#c8432e", { rot: [0.45, 0, 0] });
  g.add(new THREE.Mesh(s.geometry(), solid));
  return g;
}

/** Pemotor berjas hujan dan berhelm. Bukan tokoh, jadi bentuknya sederhana. */
const JAS = [["#2f6fb3", "#d8d5cc"], ["#c9a227", "#2a2d33"], ["#6d8a5a", "#a8322c"], ["#8a4f74", "#3f6a78"], ["#4a4f57", "#c8b48a"]] as const;
function pemotor(i: number): THREE.Object3D {
  const g = naik("motor", i, null, 0);
  const s = new Shape();
  const [jas, helm] = JAS[i];
  s.limb([0, 0.82, -0.12], [0, 1.24, -0.02], 0.17, 0.16, jas);
  // Ponco: melebar menutupi pinggul dan sebagian jok.
  s.tube([0, 0.93, -0.16], 0.34, 0.17, 0.52, 1.15, jas);
  s.tube([0, 1.28, -0.02], 0.17, 0.1, 0.12, 1, jas);
  for (const x of [-1, 1]) {
    s.limb([x * 0.17, 1.2, -0.02], [x * 0.33, 0.98, 0.16], 0.08, 0.07, jas);
    s.limb([x * 0.33, 0.98, 0.16], [x * 0.31, 1.0, 0.42], 0.06, 0.04, jas);
    s.limb([x * 0.14, 0.78, 0.02], [x * 0.2, 0.68, 0.32], 0.09, 0.07, "#2f3746");
    s.limb([x * 0.2, 0.68, 0.32], [x * 0.17, 0.32, 0.2], 0.065, 0.05, "#2f3746");
  }
  s.ball([0, 1.47, 0.02], [0.145, 0.15, 0.16], helm, undefined, 16, 12);
  s.box([0, 1.45, 0.14], [0.22, 0.1, 0.08], "#1d2a33");
  // Barang di jok belakang.
  if (i % 2) s.box([0, 0.94, -0.62], [0.42, 0.4, 0.38], i === 1 ? "#a8322c" : "#33506b");
  const m = new THREE.Mesh(s.geometry(), solid);
  m.position.y = LIFT;
  g.add(m);
  return g;
}

const JALAN: readonly (readonly [Kind, Hold])[] = [["ibu", "payung"], ["pekerja", "payung"], ["mbak", "payung"], ["mas", "kresek"], ["bapak", "payung"], ["mas", "hp"], ["pekerja", "kresek"], ["ibu", "kresek"]];
const DIAM: readonly (readonly [Kind, Seat["act"], Hold])[] = [["mbak", "berdiri", "hp"], ["bapak", "berdiri", "kopi"], ["pekerja", "berdiri", ""], ["ibu", "berdiri", "payung"], ["mas", "jongkok", ""], ["kakek", "duduk", "kopi"], ["mas", "berdiri", "hp"], ["mbak", "berdiri", "payung"]];

const D = Math.PI / 180;

function* bidikan(): Generator<Bidikan> {
  const motor = { jauh: 3.7, muka: 0.9, ppm: 200, lebar: 1.1, atas: 2.2 };
  for (const m of MOTOR_STYLES) for (const c of COLORS) for (const l of [0, 1]) yield { nama: `motor:${m.id}:${c.id}:${l}`, benda: naik("motor", m.id, c.hex, l), sudut: l * -0.12, ...motor };
  for (const m of CAR_STYLES) for (const l of [0, 1]) yield { nama: `suv:${m.id}:${l}`, benda: naik("suv", m.id, null, 0), sudut: l * -0.2, jauh: 5, muka: 2.25, ppm: 160, lebar: 1.8, atas: 2.4 };
  for (const c of COLORS) {
    // Satu putaran langkah pada laju ini kira-kira 0,42 detik.
    for (let i = 0; i < 4; i++) yield { nama: `gerobak:0:${c.id}:${i}`, benda: naik("gerobak", 0, c.hex, 0, 0.42 * (1 + i / 4), { speed: 5 }), sudut: 0, jauh: 3.6, muka: 1.9, ppm: 170, lebar: 1.4, atas: 2.3 };
    for (let i = 0; i < 3; i++) yield { nama: `perahu:0:${c.id}:${i}`, benda: naik("perahu", 0, c.hex, 0, i * 0.5), sudut: 0, jauh: 3.8, muka: 1.7, ppm: 160, lebar: 1.6, atas: 1.9 };
  }
  for (const m of CAR_STYLES) for (const [i, a] of [0, 12, 25, 40, 60].entries()) yield { nama: `macet:${m.id}:${i}`, benda: naik("suv", m.id, null, 0), sudut: a * D, jauh: 7, muka: 2.1 * Math.cos(a * D) + 0.5 * Math.sin(a * D), ppm: 120, lebar: 3.1, atas: 2.5 };
  for (let v = 0; v < JAS.length; v++) for (const [i, a] of [0, 25, 55].entries()) yield { nama: `pemotor:${v}:${i}`, benda: pemotor(v), sudut: a * D, jauh: 6, muka: 0.9 * Math.cos(a * D), ppm: 130, lebar: 1.4, atas: 2.1 };
  for (let v = 0; v < RUPA_BAJAJ; v++) for (const [i, a] of [0, 12, 25, 40, 60].entries()) yield { nama: `bajaj:${v}:${i}`, benda: dari(`bajaj:${v}`), sudut: a * D, jauh: 6, muka: 1.3 * Math.cos(a * D) + 0.35 * Math.sin(a * D), ppm: 125, lebar: 1.8, atas: 2.2 };
  for (const [i, a] of [0, 14, 32].entries()) yield { nama: `bus:${i}`, benda: dari("bus"), sudut: a * D, jauh: 11, muka: 5.4 * Math.cos(a * D), ppm: 80, lebar: 6, atas: 3.9 };
  for (let v = 0; v < RUPA_TRUK; v++) {
    for (const [i, a] of [0, 14, 34].entries()) yield { nama: `truk:${v}:${i}`, benda: truk(v), sudut: a * D, jauh: 9, muka: 3.05 * Math.cos(a * D), ppm: 98, lebar: 4, atas: 3.7 };
    // Yang melawan arah selalu di kanan pemain.
    if (v !== BUS_SEDANG) for (const [i, a] of [0, 14, 34].entries()) yield { nama: `lawan:${v}:${i}`, benda: truk(v), sudut: Math.PI + a * D, jauh: 9, muka: 3.05 * Math.cos(a * D), ppm: 98, lebar: 4, atas: 3.7 };
  }
  for (let v = 0; v < RUPA_SEPEDA; v++) for (const [i, a] of [6, 32].entries()) for (let f = 0; f < 4; f++) yield { nama: `sepeda:${v}:${i}:${f}`, benda: pesepeda(v, f / 4), sudut: a * D, jauh: 7, muka: 0.8 * Math.cos(a * D), ppm: 100, lebar: 1.2, atas: 2 };
  for (const [i, [kind, hold]] of JALAN.entries()) for (const maju of [0, 1]) for (let f = 0; f < 4; f++) {
    const pace = 1.2;
    const c = new Crowd(new THREE.Scene(), [{ act: "jalan", hold, kind, x: 0, y: 0, z: 0, yaw: 0, seat: 0, walk: { side: 1, from: 20, to: 80, pace, offset: 0.6, phase: 0 } }], i + 3);
    const p = c.people[0];
    const t = (5 + f / 4) * (1.09 / pace);
    for (let k = 0; k < 30; k++) p.update(0.05, t, []);
    c.mesh.visible = true;
    yield { nama: `orang:${i}:${maju}:${f}`, benda: angkat(c.mesh), sudut: maju ? Math.PI - 0.3 : 0.25, arah: p.root.rotation.y, pusat: naikkan(p.root.position), jauh: 9, ppm: 72, lebar: 0.95, atas: 2.5 };
  }
  for (const [i, [kind, act, hold]] of DIAM.entries()) {
    const c = new Crowd(new THREE.Scene(), [{ act, hold, kind, x: 0, y: 0, z: 0, yaw: 0, seat: act === "duduk" ? 0.42 : 0 }], i + 23, [act === "duduk" ? (s, o) => { s.box([0, 0.4, 0], [0.34, 0.04, 0.34], "#a8322c", o); for (const x of [-0.13, 0.13]) for (const z of [-0.13, 0.13]) s.box([x, 0.21, z], [0.04, 0.42, 0.04], "#a8322c", o); } : null]);
    for (let k = 0; k < 30; k++) c.people[0].update(0.05, 1 + i, []);
    yield { nama: `diam:${i}`, benda: angkat(c.mesh), sudut: Math.PI - 0.8, arah: 0, pusat: new THREE.Vector3(0, LIFT, 0), jauh: 9, ppm: 76, lebar: 0.95, atas: 2.5 };
  }
  // Dua sudut karena tulisannya tidak boleh dicerminkan: 0 untuk trotoar kiri, 1 untuk trotoar kanan.
  for (const [i, v] of DAGANG.entries()) for (const sisi of [0, 1]) yield { nama: `dagang:${v}:${sisi}`, benda: dagang(v, i), sudut: Math.PI + (sisi ? -1 : 1) * (v === "kopi" ? 1.1 : 0.55), jauh: 8, muka: 0.5, ppm: 100, lebar: 1.9, atas: 2.7 };
  for (const f of [0, 1]) {
    yield { nama: `angkut:${f}`, benda: angkut(f), sudut: 0, jauh: 4, muka: 2.1, ppm: 160, lebar: 1.4, atas: 2 };
    for (const v of [2, 3]) yield { nama: `dorong:${v - 2}:${f}`, benda: mendorong(v, f), sudut: 0.12, jauh: 7, muka: 0.3, ppm: 110, lebar: 0.7, atas: 2 };
  }
  yield { nama: "becak", benda: dari("becak"), sudut: 0.5, jauh: 8, muka: 1, ppm: 100, lebar: 1.8, atas: 2.1 };
  for (const [v, style] of [0, 3].entries()) for (const f of [0, 1]) {
    // Orang menuntun motornya yang mogok.
    const g = naik("motor", style, null, 0);
    const c = new Crowd(new THREE.Scene(), [{ act: "jalan", hold: "", kind: v ? "pekerja" : "mas", x: 0, y: 0, z: 0, yaw: 0, seat: 0, walk: { side: 1, from: 20, to: 80, pace: 1.2, offset: 0.6, phase: 0 } }], 40 + v);
    const p = c.people[0];
    for (let k = 0; k < 30; k++) p.update(0.05, (5 + f / 2) * (1.09 / 1.2), []);
    const badan = angkat(c.mesh);
    const kaki = naikkan(p.root.position);
    badan.position.add(new THREE.Vector3(0.46 - kaki.x, LIFT - kaki.y, 0.25 - kaki.z));
    badan.updateMatrixWorld(true);
    g.add(badan);
    yield { nama: `tuntun:${v}:${f}`, benda: g, sudut: 0.3, jauh: 8, muka: 0.8, ppm: 80, lebar: 1.3, atas: 2 };
  }
  for (const [kind, ppm] of [["nasi", 170], ["obat", 170], ["kucing", 200], ["kresek", 150]] as readonly (readonly [ItemKind, number])[]) {
    const o = makeItem(kind, 0);
    const g = new THREE.Group();
    g.position.y = LIFT;
    g.add(o);
    yield { nama: kind, benda: g, sudut: kind === "kucing" ? Math.PI - 0.4 : 0.5, jauh: 5, ppm, lebar: 0.6, atas: 0.9, mata: 1.4 };
  }
  const s = new Shape();
  trashShape(s);
  const sampah = new THREE.Mesh(s.geometry(), propMaterial);
  sampah.position.y = LIFT;
  yield { nama: "sampah", benda: sampah, sudut: 0.3, jauh: 6, ppm: 110, lebar: 0.9, atas: 0.8 };
}

const naikkan = (p: THREE.Vector3): THREE.Vector3 => new THREE.Vector3(p.x, p.y + LIFT, p.z);
/** Kerangka rombongan ditulis dalam koordinat dunia, jadi yang digeser wadahnya. */
function angkat(mesh: THREE.SkinnedMesh): THREE.Object3D {
  mesh.frustumCulled = false;
  mesh.bindMode = THREE.DetachedBindMode;
  mesh.matrixAutoUpdate = false;
  const g = new THREE.Group();
  g.position.y = LIFT;
  g.add(mesh);
  return g;
}

export interface Hasil { berkas: Map<string, Blob | string>; lembar: HTMLCanvasElement; wajah: HTMLCanvasElement; tokoh: Map<string, HTMLCanvasElement> }
const blob = (c: HTMLCanvasElement, q: number): Promise<Blob> => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("webp"))), "image/webp", q));

const LEBAR = 4096;
/** Sela antarpetak supaya tetangganya tidak ikut terambil saat dikecilkan. */
const SELA = 3;

export async function potret(kabar: (teks: string) => void): Promise<Hasil> {
  const studio = new Studio();
  const jepret: (ReturnType<Studio["foto"]> & { nama: string; ppm: number; muka: number })[] = [];
  for (const b of bidikan()) {
    jepret.push({ nama: b.nama, ppm: b.ppm, muka: b.muka ?? 0, ...studio.foto(b) });
    if (jepret.length % 20 === 0) {
      kabar(`${jepret.length} gambar`);
      await new Promise((r) => setTimeout(r));
    }
  }
  jepret.sort((a, b) => b.gambar.height - a.gambar.height);
  const letak = new Map<string, Sel>();
  const bulat = (n: number): number => Math.round(n * 10) / 10;
  let [x, y, baris] = [0, 0, 0];
  for (const j of jepret) {
    const { width: w, height: h } = j.gambar;
    if (x + w > LEBAR) { x = 0; y += baris + SELA; baris = 0; }
    letak.set(j.nama, [x, y, w, h, bulat(j.ax), bulat(j.ay), j.ppm, Math.round(j.muka * 100) / 100, ...j.rem]);
    x += w + SELA;
    baris = Math.max(baris, h);
  }
  const [lembar, g] = kanvas(LEBAR, y + baris);
  for (const j of jepret) { const [px, py] = letak.get(j.nama)!; g.drawImage(j.gambar, px, py); }

  // Wajah: kolom = tokoh, baris = ekspresi.
  const MUKA = 144;
  const [wajah, w] = kanvas(MUKA * COLORS.length, MUKA * 4);
  COLORS.forEach((c, i) => (["biasa", "panik", "senang", "capek"] as const).forEach((e, k) => {
    const f = studio.foto({ nama: `wajah:${c.id}:${e}`, benda: orangBerdiri(c.hex, "diam", e, 0.4, true), sudut: Math.PI - 0.14, jauh: 4, ppm: MUKA / 0.35, lebar: 0.38, atas: 0.8, mata: 0.43, pusat: new THREE.Vector3(0, LIFT + 1.12, 0) });
    // Kepala sampai dada, dari ujung rambut.
    w.save();
    w.beginPath();
    w.rect(i * MUKA, k * MUKA, MUKA, MUKA);
    w.clip();
    w.drawImage(f.gambar, i * MUKA + MUKA / 2 - f.ax, k * MUKA + 4);
    w.restore();
  }));

  const tokoh = new Map<string, HTMLCanvasElement>();
  const besar = (nama: string, benda: THREE.Object3D, sudut: number, jauh: number, ppm: number, lebar: number, atas = 2.6): void => { tokoh.set(nama, studio.foto({ nama, benda, sudut, jauh, ppm, lebar, atas, mata: 1.25 }).gambar); };
  for (const c of COLORS) {
    for (const m of MOTOR_STYLES) besar(`motor-${m.id}-${c.id}`, naik("motor", m.id, c.hex, 0, 0, { speed: 0 }), Math.PI - 1.0, 6, 350, 1.5);
    besar(`gerobak-0-${c.id}`, naik("gerobak", 0, c.hex, 0, 0, { speed: 0 }), Math.PI - 0.85, 6, 190, 2.6);
    besar(`perahu-0-${c.id}`, naik("perahu", 0, c.hex, 0, 0, { speed: 0 }), Math.PI - 0.8, 6.4, 180, 2.6);
    besar(`diam-${c.id}`, orangBerdiri(c.hex, "diam", "biasa"), Math.PI - 0.25, 6, 350, 1.1);
    besar(`senang-${c.id}`, orangBerdiri(c.hex, "senang", "senang", 0.27), Math.PI - 0.2, 6, 350, 1.1);
    besar(`sedih-${c.id}`, orangBerdiri(c.hex, "sedih", "capek"), Math.PI - 0.25, 6, 350, 1.1);
    kabar(`tokoh ${c.tokoh}`);
    await new Promise((q) => setTimeout(q));
  }
  for (const m of CAR_STYLES) besar(`suv-${m.id}`, naik("suv", styleFor("suv", m.id), null, 0), Math.PI - 0.78, 9.5, 202, 3.4);
  studio.dispose();

  const berkas = new Map<string, Blob | string>();
  berkas.set("lembar.webp", await blob(lembar, 0.86));
  berkas.set("lembar.json", `{\n${[...letak].sort(([a], [b]) => a.localeCompare(b)).map(([n, s]) => `${JSON.stringify(n)}:${JSON.stringify(s)}`).join(",\n")}\n}\n`);
  berkas.set("wajah.webp", await blob(wajah, 0.94));
  for (const [n, c] of tokoh) berkas.set(`tokoh/${n}.webp`, await blob(c, 0.93));
  return { berkas, lembar, wajah, tokoh };
}
