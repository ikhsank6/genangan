import * as THREE from "three";
import url from "../models/kendaraan.bin?url";

/** Isi kendaraan.bin, ditulis oleh art/haluskan.py. */
interface PartHead { dari: number; titik: number; sudut: number; tinta: number; skala: number }
interface Head { warna: string[]; model: Record<string, { data: Record<string, unknown>; bagian: Record<string, PartHead> }> }

export interface ModelPart {
  geometry: THREE.BufferGeometry;
  /** Titik yang sama, hanya segitiga yang mendapat garis tepi. */
  ink: THREE.BufferGeometry | null;
}
export interface Model<T> { data: T; part(key: string): ModelPart | null }

let head: Head | null = null;
let body = new ArrayBuffer(0);
const cache = new Map<string, ModelPart>();

let loading: Promise<void> | null = null;
/** Ditunggu sebelum adegan atau potret kendaraan dibuat. Berkasnya hanya diunduh sekali. */
export function loadModels(): Promise<void> {
  loading ??= download().catch((e: unknown) => {
    loading = null;
    throw e;
  });
  return loading;
}
async function download(): Promise<void> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Model kendaraan gagal diunduh (${res.status})`);
  const raw = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const size = new DataView(raw).getUint32(0, true);
  body = raw.slice(4 + size);
  head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))) as Head;
}

function read(p: PartHead, colors: readonly THREE.Color[]): ModelPart {
  const n = p.titik * 3;
  const place = new Int16Array(body, p.dari, n);
  const index = new Uint16Array(body, p.dari + n * 2, p.sudut);
  const normals = new Int8Array(body, p.dari + n * 2 + p.sudut * 2, n * 2);
  const shade = new Uint8Array(body, p.dari + n * 4 + p.sudut * 2, p.titik);
  const color = new Float32Array(n);
  shade.forEach((c, i) => colors[c].toArray(color, i * 3));
  const make = (count: number, names: readonly string[]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    for (const name of names) g.setAttribute(name, attributes[name]);
    g.setIndex(order);
    g.setDrawRange(0, count);
    g.computeBoundingSphere();
    return g;
  };
  const attributes: Record<string, THREE.BufferAttribute> = {
    position: new THREE.BufferAttribute(Float32Array.from(place, (v) => v * p.skala), 3),
    normal: new THREE.BufferAttribute(Float32Array.from(normals.subarray(0, n), (v) => v / 127), 3),
    aSmooth: new THREE.BufferAttribute(Float32Array.from(normals.subarray(n), (v) => v / 127), 3),
    color: new THREE.BufferAttribute(color, 3)
  };
  const order = new THREE.BufferAttribute(index, 1);
  return { geometry: make(p.sudut, ["position", "normal", "color"]), ink: p.tinta ? make(p.tinta, ["position", "aSmooth"]) : null };
}

let palette: THREE.Color[] = [];
export function modelOf<T>(name: string): Model<T> {
  const m = head?.model[name];
  if (!head || !m) throw new Error(`Model ${name} tidak ada di kendaraan.bin`);
  if (!palette.length) palette = head.warna.map((c) => new THREE.Color(c));
  return {
    data: m.data as T,
    part: (key) => {
      const p = m.bagian[key];
      if (!p) return null;
      const id = `${name}/${key}`;
      let made = cache.get(id);
      if (!made) cache.set(id, (made = read(p, palette)));
      return made;
    }
  };
}
