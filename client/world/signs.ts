import * as THREE from "three";

const W = 1024;
const H = 2048;
const ROW_H = 128;
interface Sign { row: number; from: number; to: number; bg: string; fg: string; text: string; sub?: string; edge?: string }

/** Semua papan nama dalam satu tekstur. Nama jalan, underpass, dan halte asli. Nama usaha karangan (docs/riset-cerita.md). */
const SIGNS = {
  warung: { row: 0, from: 0, to: 1024, bg: "#f1f4ee", fg: "#bf1f1c", text: "Mie Ayam Bu Narti", sub: "Mie ayam, bakso, teh hangat. Banjir tetap buka", edge: "#17357a" },
  komplek: { row: 1, from: 0, to: 640, bg: "#2f5d45", fg: "#f1f4ee", text: "Jl. Pondok Karya" },
  ronda: { row: 1, from: 640, to: 1024, bg: "#e9e3d2", fg: "#17357a", text: "Pos Ronda RT 05" },
  underpass: { row: 2, from: 0, to: 640, bg: "#1d4f3c", fg: "#ffffff", text: "Underpass Mampang" },
  tinggi: { row: 2, from: 640, to: 1024, bg: "#e0b02c", fg: "#20262c", text: "Nyalakan lampu" },
  halte1: { row: 3, from: 0, to: 512, bg: "#17357a", fg: "#ffffff", text: "Patra Kuningan" },
  halte2: { row: 3, from: 512, to: 1024, bg: "#17357a", fg: "#ffffff", text: "Karet Kuningan" },
  flyover: { row: 4, from: 0, to: 1024, bg: "#1d4f3c", fg: "#ffffff", text: "Flyover Kuningan, 100 m lagi", sub: "Jalan kering" },
  vms: { row: 5, from: 0, to: 1024, bg: "#0b0d0c", fg: "#ffb43a", text: "Banjir di depan. Jangan diterobos." },
  siaga: { row: 6, from: 0, to: 512, bg: "#f1f4ee", fg: "#17357a", text: "Pos Siaga" },
  posko: { row: 6, from: 512, to: 1024, bg: "#d9632b", fg: "#ffffff", text: "Posko SAR" },
  mart: { row: 7, from: 0, to: 1024, bg: "#e4dfd3", fg: "#a8322c", text: "Mampir Mart 24 Jam", edge: "#3f6a78" },
  kopi: { row: 8, from: 0, to: 512, bg: "#231a14", fg: "#ecc27a", text: "Kopi Tubruk" },
  karaoke: { row: 8, from: 512, to: 1024, bg: "#2b1416", fg: "#ee9a8c", text: "Karaoke Melati" },
  apotek: { row: 9, from: 0, to: 512, bg: "#14382c", fg: "#c4e6d2", text: "Apotek 24 Jam" },
  servis: { row: 9, from: 512, to: 1024, bg: "#1b2a3a", fg: "#c3d9e6", text: "Servis Motor" },
  martabak: { row: 10, from: 0, to: 512, bg: "#4a1a14", fg: "#efbd6c", text: "Martabak Manis" },
  kos: { row: 10, from: 512, to: 1024, bg: "#23283a", fg: "#d3d8e6", text: "Kos Putra Putri" },
  rute: { row: 11, from: 0, to: 512, bg: "#0b0d0c", fg: "#ffb43a", text: "Flyover Kuningan" },
  listrik: { row: 11, from: 512, to: 1024, bg: "#2c5088", fg: "#ffffff", text: "Bus Listrik" },
  gerobak: { row: 12, from: 0, to: 640, bg: "#e9e3d2", fg: "#bf1f1c", text: "Nyeberang Rp20 ribu" },
  jalan: { row: 12, from: 640, to: 1024, bg: "#1d4f3c", fg: "#ffffff", text: "Jl. H.R. Rasuna Said" }
} satisfies Record<string, Sign>;
export type SignId = keyof typeof SIGNS;

export const signAspect = (id: SignId): number => (SIGNS[id].to - SIGNS[id].from) / ROW_H;
export function signUv(id: SignId): [number, number][] {
  const s = SIGNS[id];
  const u0 = s.from / W;
  const u1 = s.to / W;
  const v1 = 1 - (s.row * ROW_H) / H;
  const v0 = v1 - ROW_H / H;
  return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
}

export function signTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const g = c.getContext("2d")!;
  const draw = (): void => {
    for (const s of Object.values<Sign>(SIGNS)) {
      const y = s.row * ROW_H;
      const w = s.to - s.from;
      g.fillStyle = s.bg;
      g.fillRect(s.from, y, w, ROW_H);
      if (s.edge) {
        g.fillStyle = s.edge;
        g.fillRect(s.from, y, w, 8);
        g.fillRect(s.from, y + ROW_H - 8, w, 8);
      }
      g.fillStyle = s.fg;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const fit = (text: string, size: number, weight: number, cy: number): void => {
        g.font = `${weight} ${size}px "Plus Jakarta Sans Variable", sans-serif`;
        const k = Math.min(1, (w - 40) / g.measureText(text).width);
        g.font = `${weight} ${Math.floor(size * k)}px "Plus Jakarta Sans Variable", sans-serif`;
        g.fillText(text, s.from + w / 2, cy);
      };
      fit(s.text, s.sub ? 62 : 66, 800, y + (s.sub ? 48 : 66));
      if (s.sub) fit(s.sub, 34, 600, y + 97);
    }
  };
  draw();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  document.fonts.load('800 60px "Plus Jakarta Sans Variable"').then(() => { draw(); t.needsUpdate = true; }, () => undefined);
  return t;
}

/** Fasad gedung kantor: 8 lantai kali 8 bidang kaca. `light` = jendela yang lampunya menyala. */
export function facadeTextures(rng: () => number): { wall: THREE.CanvasTexture; light: THREE.CanvasTexture } {
  const make = (draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    draw(c.getContext("2d")!);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const wall = make((g) => {
    g.fillStyle = "#d8d3ca";
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const v = 70 + Math.floor(rng() * 44);
      const f = g.createLinearGradient(0, y * 32 + 7, 0, y * 32 + 27);
      f.addColorStop(0, `rgb(${v + 40},${v + 66},${v + 88})`);
      f.addColorStop(1, `rgb(${v - 10},${v + 8},${v + 26})`);
      g.fillStyle = f;
      g.fillRect(x * 32 + 2, y * 32 + 7, 28, 20);
    }
    g.fillStyle = "rgba(0,0,0,0.25)";
    for (let y = 0; y < 8; y++) g.fillRect(0, y * 32 + 27, 256, 2);
  });
  const lit = ["#ffd9a0", "#ffe8c4", "#dfe8f2", "#ffcf8c"];
  const light = make((g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      if (rng() > 0.36) continue;
      g.fillStyle = lit[Math.floor(rng() * lit.length)];
      g.globalAlpha = 0.3 + rng() * 0.55;
      g.fillRect(x * 32 + 2, y * 32 + 7, 28, 20);
    }
  });
  return { wall, light };
}
