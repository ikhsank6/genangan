import * as THREE from "three";
import url from "../models/kendaraan.bin?url";
import peopleUrl from "../models/orang.bin?url";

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
/** Ditunggu sebelum adegan, tokoh, atau potret dibuat. Berkasnya hanya diunduh sekali. */
export function loadModels(): Promise<void> {
  loading ??= Promise.all([download(), downloadPeople()]).then(() => {}).catch((e: unknown) => {
    loading = null;
    throw e;
  });
  return loading;
}
async function open(from: string, what: string): Promise<{ head: unknown; body: ArrayBuffer }> {
  const res = await fetch(from);
  if (!res.ok || !res.body) throw new Error(`Model ${what} gagal diunduh (${res.status})`);
  const raw = await new Response(res.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const size = new DataView(raw).getUint32(0, true);
  return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, size))), body: raw.slice(4 + size) };
}
async function download(): Promise<void> {
  const got = await open(url, "kendaraan");
  body = got.body;
  head = got.head as Head;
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

// ---------- Tokoh: orang.bin, ditulis oleh art/orang.py ----------

type P3 = readonly [number, number, number];
/** Ukuran tubuh pada bentuk aslinya, dengan lengan terbuka `buka` radian dan tungkai `jejak` radian. */
export interface PersonData {
  warna: string;
  /** Letak sendi, urut `B` di avatar.ts. */
  sendi: readonly P3[];
  buka: number; jejak: number;
  /** Skala, pusat kepala, pusat mata kiri, dan jari-jari bola matanya. */
  kepala: number; pusat: P3; mata: P3; bola: number;
  tangan: number;
}
interface PersonHead { dari: number; titik: number; sudut: number; tinta: number; skala: number; data: PersonData }
export interface PersonModel {
  geometry: THREE.BufferGeometry;
  /** Titik yang sama, hanya segitiga yang mendapat garis tepi. */
  ink: THREE.BufferGeometry;
  data: PersonData;
}

let people: Record<string, PersonHead> = {};
let peopleBody = new ArrayBuffer(0);
const known = new Map<string, PersonModel>();
async function downloadPeople(): Promise<void> {
  const got = await open(peopleUrl, "tokoh");
  peopleBody = got.body;
  people = got.head as Record<string, PersonHead>;
}

/** `id` = id warna di COLORS. */
export function personOf(id: string): PersonModel {
  const old = known.get(id);
  if (old) return old;
  const p = people[id];
  if (!p) throw new Error(`Tokoh ${id} tidak ada di orang.bin`);
  let at = p.dari;
  const take = <T>(size: number, count: number, make: (from: number) => T): T => {
    const out = make(at);
    at += size * count;
    return out;
  };
  const n = p.titik;
  const place = take(2, n * 3, (f) => new Int16Array(peopleBody, f, n * 3));
  const index = take(2, p.sudut, (f) => new Uint16Array(peopleBody, f, p.sudut));
  const normal = take(1, n * 3, (f) => new Int8Array(peopleBody, f, n * 3));
  const paint = take(1, n * 3, (f) => new Uint8Array(peopleBody, f, n * 3));
  const kind = take(1, n, (f) => new Uint8Array(peopleBody, f, n));
  const bone = take(1, n * 4, (f) => new Uint8Array(peopleBody, f, n * 4));
  const weight = take(1, n * 4, (f) => new Uint8Array(peopleBody, f, n * 4));
  const color = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n * 3; i += 3) c.setRGB(paint[i] / 255, paint[i + 1] / 255, paint[i + 2] / 255, THREE.SRGBColorSpace).toArray(color, i);
  const attributes = {
    position: new THREE.BufferAttribute(Float32Array.from(place, (v) => v * p.skala), 3),
    normal: new THREE.BufferAttribute(Float32Array.from(normal, (v) => v / 127), 3),
    color: new THREE.BufferAttribute(color, 3),
    aKind: new THREE.BufferAttribute(Float32Array.from(kind), 1),
    skinIndex: new THREE.BufferAttribute(Uint16Array.from(bone), 4),
    skinWeight: new THREE.BufferAttribute(Float32Array.from(weight, (v) => v / 255), 4)
  };
  const order = new THREE.BufferAttribute(index, 1);
  const make = (count: number, skip: string): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(attributes)) if (name !== skip) g.setAttribute(name, a);
    g.setIndex(order);
    g.setDrawRange(0, count);
    return g;
  };
  const made = { geometry: make(p.sudut, ""), ink: make(p.tinta, "aKind"), data: p.data };
  known.set(id, made);
  return made;
}
