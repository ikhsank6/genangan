import { BUMPS, depthAt, headingAt, roadEdge, RUTE, SAFE_POSTS, walkEdge } from "../../shared/map.ts";
import { Benda } from "./benda.ts";
import { kanvas } from "./gambar.ts";
import { bisaDiTepi, dekatBarang, gayaDi, rupa } from "./rupa.ts";

type Larangan = "parkir" | "stop" | "putar" | "30" | "40" | "50" | "tinggi";
type Peringatan = "kiri" | "kanan" | "penyeberangan" | "gundukan" | "licin" | "hati" | "genangan";
type Biru = "lajur" | "sepeda" | "halte" | "seberang";
type Jenis = Larangan | Peringatan | Biru | "tikungKiri" | "tikungKanan";

const LARANGAN: readonly string[] = ["parkir", "stop", "putar", "30", "40", "50", "tinggi"];
const BIRU: readonly string[] = ["lajur", "sepeda", "halte", "seberang"];
/** Lebar pelat, meter. Yang tidak disebut memakai ukuran belah ketupat. */
const lebarPelat = (jenis: Jenis): number => LARANGAN.includes(jenis) ? 0.84 : BIRU.includes(jenis) ? 0.8 : jenis.startsWith("tikung") ? 0.92 : 1.04;

const ORANG = "M-5 6 L3 -24 M-5 6 L13 16 L22 37 M-5 6 L-23 37 M-32 -3 L-13 -9 L3 -24 L21 -14 L23 3";
const garis = (g: CanvasRenderingContext2D, tebal: number, jalur: string): void => {
  g.lineWidth = tebal;
  g.stroke(new Path2D(jalur));
};

function larangan(g: CanvasRenderingContext2D, jenis: Larangan, tinta: string): void {
  g.beginPath();
  g.arc(0, 0, 87, 0, Math.PI * 2);
  g.fillStyle = "#edece6";
  g.fill();
  g.lineWidth = jenis === "parkir" || jenis === "stop" || jenis === "putar" ? 13 : 17;
  g.strokeStyle = "#bf292b";
  g.stroke();
  g.fillStyle = tinta;
  g.textAlign = "center";
  if (jenis === "tinggi") {
    g.font = "bold 52px sans-serif";
    g.fillText("4,5 m", 0, 19, 128);
    g.fill(new Path2D("M-17 -62 H17 L0 -38 Z M-17 62 H17 L0 38 Z"));
  } else if (jenis === "putar") {
    g.strokeStyle = tinta;
    garis(g, 15, "M24 48 V-10 Q24 -38 -2 -38 Q-28 -38 -28 -10 V8");
    g.fill(new Path2D("M-50 6 H-6 L-28 38 Z"));
  } else {
    g.font = `bold ${jenis === "parkir" || jenis === "stop" ? 128 : 92}px sans-serif`;
    g.fillText(jenis === "parkir" ? "P" : jenis === "stop" ? "S" : jenis, 0, jenis === "parkir" || jenis === "stop" ? 46 : 33);
  }
  if (jenis !== "parkir" && jenis !== "stop" && jenis !== "putar") return;
  g.strokeStyle = "#bf292b";
  garis(g, 13, "M-62 -62 L62 62");
}

function biru(g: CanvasRenderingContext2D, jenis: Biru): void {
  g.beginPath();
  if (jenis === "lajur" || jenis === "sepeda") g.arc(0, 0, 90, 0, Math.PI * 2);
  else g.roundRect(-90, -90, 180, 180, 14);
  g.fillStyle = "#1c5599";
  g.fill();
  g.strokeStyle = g.fillStyle = "#f1f1ec";
  g.lineWidth = 6;
  g.stroke();
  g.lineCap = "round";
  if (jenis === "lajur") {
    g.lineCap = "butt";
    garis(g, 22, "M42 -42 L-14 14");
    g.fill(new Path2D("M-46 46 L-40 -16 L16 40 Z"));
  } else if (jenis === "sepeda") {
    g.lineWidth = 8;
    for (const x of [-36, 36]) {
      g.beginPath();
      g.arc(x, 18, 23, 0, Math.PI * 2);
      g.stroke();
    }
    garis(g, 8, "M-36 18 L-16 -20 H22 L2 18 H-36 M2 18 L-20 -32 M-31 -32 H-10 M36 18 L18 -36 H32");
  } else if (jenis === "halte") {
    g.beginPath();
    g.roundRect(-46, -56, 92, 98, 12);
    g.fill();
    g.fillRect(-38, 38, 20, 20);
    g.fillRect(18, 38, 20, 20);
    g.fillStyle = "#1c5599";
    g.fillRect(-36, -40, 72, 42);
    for (const x of [-28, 28]) {
      g.beginPath();
      g.arc(x, 22, 8, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    g.fill(new Path2D("M0 -76 L78 68 H-78 Z"));
    g.fillStyle = g.strokeStyle = "#171b23";
    g.translate(2, 22);
    g.scale(0.82, 0.82);
    g.beginPath();
    g.arc(7, -41, 10, 0, 7);
    g.fill();
    garis(g, 10, ORANG);
  }
}

/** Pengarah tikungan: panah tebal di sisi luar belokan. */
function tikungan(g: CanvasRenderingContext2D, kiri: boolean, tinta: string): void {
  g.fillStyle = tinta;
  g.beginPath();
  g.roundRect(-76, -94, 152, 188, 8);
  g.fill();
  g.fillStyle = "#efac26";
  if (kiri) g.scale(-1, 1);
  g.fill(new Path2D("M-48 -78 H4 L54 0 L4 78 H-48 L2 0 Z"));
}

/** Seluruh ikon berbagi satu gambar per jenis, termasuk ketika dilihat dari tikungan. */
function pelat(jenis: Jenis): HTMLCanvasElement {
  const [c, g] = kanvas(192, 192);
  g.translate(96, 96);
  g.lineJoin = "round";
  const tinta = "#171b23";
  if (LARANGAN.includes(jenis)) larangan(g, jenis as Larangan, tinta);
  else if (BIRU.includes(jenis)) {
    g.save();
    biru(g, jenis as Biru);
    g.restore();
  } else if (jenis === "tikungKiri" || jenis === "tikungKanan") {
    g.save();
    tikungan(g, jenis === "tikungKiri", tinta);
    g.restore();
  } else {
    g.save();
    g.rotate(Math.PI / 4);
    g.beginPath();
    g.roundRect(-66, -66, 132, 132, 6);
    g.fillStyle = "#efac26";
    g.fill();
    g.strokeStyle = tinta;
    g.lineWidth = 5;
    g.stroke();
    g.restore();
    g.fillStyle = g.strokeStyle = tinta;
    if (jenis === "gundukan") {
      g.fill(new Path2D("M-55 18 H-41 C-25 18 -29 -16 0 -16 S25 18 41 18 H55 V25 H-55Z"));
    } else if (jenis === "penyeberangan") {
      g.beginPath();
      g.arc(7, -41, 10, 0, 7);
      g.fill();
      g.lineCap = "round";
      garis(g, 10, ORANG);
      for (let x = -32; x <= 32; x += 16) g.fillRect(x - 6, 43, 12, 5);
    } else if (jenis === "hati") {
      g.fill(new Path2D("M-11 -54 H11 L7 18 H-7 Z"));
      g.beginPath();
      g.arc(0, 38, 10, 0, 7);
      g.fill();
    } else if (jenis === "licin" || jenis === "genangan") {
      g.fill(new Path2D("M-36 6 V-12 L-25 -16 L-16 -36 H16 L25 -16 L36 -12 V6 Z"));
      g.fillStyle = "#efac26";
      g.fill(new Path2D("M-17 -17 L-11 -30 H11 L17 -17 Z"));
      g.lineCap = "round";
      if (jenis === "licin") garis(g, 7, "M-22 14 C-6 24 -38 34 -20 48 M22 14 C38 24 6 34 24 48");
      else garis(g, 7, "M-46 18 Q-34 8 -23 18 T0 18 T23 18 T46 18 M-30 36 Q-20 27 -10 36 T10 36 T30 36");
    } else {
      if (jenis === "kanan") g.scale(-1, 1);
      g.lineWidth = 17;
      g.stroke(new Path2D("M17 50 V5 Q17 -16 -6 -16 H-17"));
      g.fill(new Path2D("M-46 -16 L-10 -40 V8 Z"));
    }
  }
  g.globalCompositeOperation = "source-atop";
  const lapis = g.createLinearGradient(-80, -90, 50, 90);
  lapis.addColorStop(0, "#fff3df42");
  lapis.addColorStop(1, "#11172c38");
  g.fillStyle = lapis;
  g.fillRect(-96, -96, 192, 192);
  return c;
}

/** Papan kecil di bawah rambu, menjelaskan bahayanya dengan kata. */
type Keterangan = "Rawan genangan" | "Licin saat hujan" | "Pelan-pelan";
function papanKecil(teks: Keterangan): HTMLCanvasElement {
  const [c, g] = kanvas(256, 80);
  g.fillStyle = "#efac26";
  g.fillRect(0, 0, 256, 80);
  g.strokeStyle = g.fillStyle = "#171b23";
  g.lineWidth = 5;
  g.strokeRect(5, 5, 246, 70);
  g.font = "bold 34px sans-serif";
  g.textAlign = "center";
  g.fillText(teks, 128, 52, 228);
  return c;
}

/** [s, sisi, jenis]. Jaraknya diatur supaya tidak menempel di tiang listrik, lampu, baliho, atau halte. */
type Pasang = readonly [number, -1 | 1, Jenis, Keterangan?];
const MAMPANG: readonly Pasang[] = [
  // Jalan Pondok Karya
  [9, -1, "parkir"], [20, -1, "30"], [35, 1, "penyeberangan"], [47, 1, "seberang"], [54, -1, "licin", "Licin saat hujan"],
  [64, 1, "genangan", "Rawan genangan"], [66, -1, "stop"], [75, 1, "putar"], [88, 1, "stop"], [96, -1, "kiri"], [99, 1, "30"],
  [114, 1, "tikungKiri"], [122, 1, "tikungKiri"], [138, 1, "tikungKiri"], [128, -1, "hati", "Pelan-pelan"], [146, 1, "parkir"], [153, -1, "stop"],
  [166, 1, "licin", "Licin saat hujan"], [186, 1, "stop"], [197, 1, "kanan"],
  [211, -1, "tikungKanan"], [222, -1, "tikungKanan"], [232, -1, "tikungKanan"], [218, 1, "putar"], [234, 1, "30"], [246, 1, "parkir"],
  [260, 1, "genangan", "Rawan genangan"], [269, -1, "kiri"], [280, -1, "stop"], [283, 1, "putar"], [291, 1, "tikungKiri"], [306, 1, "tikungKiri"],
  [298, -1, "genangan", "Rawan genangan"], [308, -1, "40"], [319, -1, "tinggi"], [321, 1, "parkir"],
  // Jalan H.R. Rasuna Said
  [548, 1, "kanan"], [582, -1, "tikungKanan"], [596, -1, "tikungKanan"], [590, 1, "genangan", "Rawan genangan"], [606, -1, "50"], [616, 1, "parkir"], [616, -1, "sepeda"],
  [627, 1, "stop"], [637, -1, "lajur"], [642, 1, "50"], [656, 1, "putar"], [672, -1, "halte"], [683, 1, "licin", "Licin saat hujan"],
  [696, -1, "kiri"], [706, 1, "stop"], [715, -1, "sepeda"], [732, -1, "stop"], [738, 1, "putar"], [747, -1, "genangan", "Rawan genangan"], [752, 1, "parkir"],
  [759, -1, "lajur"], [777, 1, "50"], [778, -1, "50"], [787, -1, "seberang"], [797, 1, "seberang"], [807, -1, "hati", "Pelan-pelan"], [806, 1, "stop"],
  [827, 1, "genangan", "Rawan genangan"], [837, -1, "sepeda"], [836, 1, "putar"], [848, -1, "licin", "Licin saat hujan"], [852, 1, "parkir"], [864, 1, "50"],
  [867, -1, "halte"], [885, 1, "stop"], [894, 1, "kanan"], [906, -1, "tikungKanan"], [914, -1, "tikungKanan"], [925, -1, "tikungKanan"], [914, 1, "putar"],
  [943, -1, "stop"], [946, 1, "50"], [957, -1, "lajur"], [959, 1, "parkir"], [970, -1, "sepeda"], [974, 1, "licin", "Licin saat hujan"], [989, -1, "50"], [988, 1, "stop"]
];

/** Rambu untuk rute yang tidak punya daftar sendiri, dari tikungan, genangan, dan lebar jalannya. */
function susunRambu(): Pasang[] {
  const hasil: Pasang[] = [];
  const isi = (s: number, sisi: -1 | 1): boolean => hasil.some(([p, q]) => q === sisi && Math.abs(p - s) < 7);
  const tambah = (s: number, sisi: -1 | 1, jenis: Jenis, teks?: Keterangan): void => { if (!isi(s, sisi)) hasil.push([Math.round(s), sisi, jenis, teks]); };
  for (const [a, b, sudut] of RUTE.bends) {
    const kiri = sudut > 0;
    tambah(a - 14, kiri ? -1 : 1, kiri ? "kiri" : "kanan");
    // Panah tebal berdiri di sisi luar belokan.
    for (let s = a + 6; s < b - 4; s += 11) tambah(s, kiri ? 1 : -1, kiri ? "tikungKiri" : "tikungKanan");
  }
  for (const p of SAFE_POSTS) if (p.side && p.name.startsWith("Halte")) tambah(p.from - 4, p.side, "halte");
  for (let s = 40; s < RUTE.finish - 20; s += 78) {
    const sisi = s % 2 ? 1 : -1;
    const luar = depthAt(s, sisi * (roadEdge(s, sisi) - 1), 0);
    if (luar > 0.3) tambah(s, sisi, "genangan", "Rawan genangan");
    else tambah(s, sisi, "licin", "Licin saat hujan");
  }
  const lain: readonly Jenis[] = ["parkir", "stop", gayaDi(200) === "besar" ? "50" : "30", "putar", "seberang", "stop", "parkir", "penyeberangan"];
  for (const sisi of [-1, 1] as const) for (let s = sisi < 0 ? 12 : 22, i = sisi < 0 ? 0 : 3; s < RUTE.finish - 12; s += 19, i++) tambah(s, sisi, lain[i % lain.length]);
  return hasil;
}

export function rambuTepi(): Benda[] {
  const hasil: Benda[] = [];
  const gambar = new Map<string, HTMLCanvasElement>();
  const ambil = (kunci: string, buat: () => HTMLCanvasElement): HTMLCanvasElement => {
    let c = gambar.get(kunci);
    if (!c) gambar.set(kunci, c = buat());
    return c;
  };
  const { sepeda, nama } = rupa();
  const bersepeda = (s: number): boolean => sepeda !== null && s >= sepeda.from - 4 && s < sepeda.to;
  const pasang = (s: number, sisi: -1 | 1, jenis: Jenis, teks?: Keterangan): void => {
    if (!bisaDiTepi(s, sisi, 1)) return;
    const d = sisi * (walkEdge(s, sisi) + (sisi < 0 && bersepeda(s) ? 1.55 : 0.43));
    const w = lebarPelat(jenis);
    const y = teks ? 2.85 : 2.65;
    // Di tikungan pelatnya diputar ke arah yang datang, bukan tegak lurus jalan di titik itu.
    const putar = headingAt(s - 12) - headingAt(s);
    const [ds, dd] = [Math.sin(putar), Math.cos(putar)];
    const b = new Benda(s);
    b.balok(s, d, 0.25, 0.25, 0.34, 0.51, "#615e60")
      .balok(s, d, 0.09, 0.09, 0.51, y + 0.08, "#77797d")
      .muka(s - 0.05, d - 0.035, d - 0.01, 0.52, y, "#aba8a3");
    const cetak = (c: HTMLCanvasElement, lebar: number, bawah: number, atas: number): void => {
      b.cetak(c, s - 0.07 - ds * lebar / 2, d - dd * lebar / 2, s - 0.07 + ds * lebar / 2, d + dd * lebar / 2, bawah, atas);
    };
    cetak(ambil(jenis, () => pelat(jenis)), w, y - w / 2, y + w / 2);
    if (teks) cetak(ambil(teks, () => papanKecil(teks)), 1.12, y - w / 2 - 0.41, y - w / 2 - 0.06);
    hasil.push(b);
  };
  if (RUTE.id === "mampang") for (const [s, sisi, jenis, teks] of MAMPANG) pasang(s, sisi, jenis, teks);
  else for (const [s, sisi, jenis, teks] of susunRambu()) if (!dekatBarang(s, sisi)) pasang(s, sisi, jenis, teks);
  for (const s of BUMPS) pasang(s - 15, -1, "gundukan");
  for (const pos of SAFE_POSTS) if (pos.name.startsWith("Halte")) pasang(pos.from - 10, -1, "penyeberangan");
  for (const [s, sisi, id] of nama) {
    if (!bisaDiTepi(s, sisi, 1)) continue;
    const d = sisi * (walkEdge(s, sisi) + (sisi < 0 && bersepeda(s) ? 1.5 : 0.6));
    hasil.push(new Benda(s).balok(s, d, 0.1, 0.1, 0.34, 3.82, "#4a5058").nama(id, s - 0.1, d, 3.82, 2.8));
  }
  return hasil;
}
