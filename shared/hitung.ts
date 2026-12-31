export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export function smoothstep(a: number, b: number, v: number): number {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}
/** Nilai di antara titik-titik `[s, nilai]` yang urut, dengan peralihan halus. */
export function jejak(keys: readonly (readonly [number, number])[], s: number): number {
  if (s <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [b, vb] = keys[i];
    if (s <= b) return lerp(keys[i - 1][1], vb, smoothstep(keys[i - 1][0], b, s));
  }
  return keys[keys.length - 1][1];
}
