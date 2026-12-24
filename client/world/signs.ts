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
  mart: { row: 7, from: 0, to: 1024, bg: "#ffffff", fg: "#e5277e", text: "Mampir Mart 24 Jam", edge: "#13b5c9" },
  kopi: { row: 8, from: 0, to: 512, bg: "#2a1030", fg: "#ffd84a", text: "Kopi Tubruk", edge: "#ffd84a" },
  karaoke: { row: 8, from: 512, to: 1024, bg: "#2b0b3a", fg: "#ff6fc8", text: "Karaoke Melati", edge: "#ff6fc8" },
  apotek: { row: 9, from: 0, to: 512, bg: "#06302a", fg: "#4dffb0", text: "Apotek 24 Jam", edge: "#4dffb0" },
  servis: { row: 9, from: 512, to: 1024, bg: "#071f42", fg: "#5fd4ff", text: "Servis Motor", edge: "#5fd4ff" },
  martabak: { row: 10, from: 0, to: 512, bg: "#4a0d14", fg: "#ffb03a", text: "Martabak Manis", edge: "#ff5a3c" },
  kos: { row: 10, from: 512, to: 1024, bg: "#101a4a", fg: "#b6c4ff", text: "Kos Putra Putri", edge: "#8c9bff" },
  rute: { row: 11, from: 0, to: 512, bg: "#0b0d0c", fg: "#ffb43a", text: "Flyover Kuningan" },
  listrik: { row: 11, from: 512, to: 1024, bg: "#2560d6", fg: "#ffffff", text: "Bus Listrik" },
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

/** Jendela gedung. Sebagian menyala, polanya tetap. */
export function windowTexture(rng: () => number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, 256, 256);
  const lit = ["#ffd58a", "#ffe6b8", "#cfe2ff", "#ffc56b"];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const on = rng() < 0.42;
    g.fillStyle = on ? lit[Math.floor(rng() * lit.length)] : "#10161f";
    g.globalAlpha = on ? 0.55 + rng() * 0.45 : 1;
    g.fillRect(x * 32 + 5, y * 32 + 8, 22, 16);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
