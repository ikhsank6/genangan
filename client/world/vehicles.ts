import * as THREE from "three";
import { styleFor, type VehicleType } from "../../shared/config.ts";
import { modelOf, type Model } from "./models.ts";
import { outline, toon, wetLine } from "./toon.ts";

export const paint = wetLine(toon());
const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
const glass = new THREE.MeshBasicMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.26, depthWrite: false });

export interface VehicleModel {
  root: THREE.Group;
  /** Bagian yang ikut stang. */
  steer: THREE.Group | null;
  wheels: THREE.Object3D[];
  wheelRadius: number;
  /** Titik lampu depan di ruang lokal, untuk cahaya sorot. */
  headlight: THREE.Vector3 | null;
}
interface VehicleData { r?: number; x?: number; head?: [number, number, number] }

/** Poros stang motor. */
const PIVOT = 0.47;
const MOTOR_WHEEL_Z = 0.65;

/** Bagian padat mendapat kulit garis tepi sebagai anak. */
function mesh(m: Model<VehicleData>, key: string, material: THREE.Material): THREE.Mesh | null {
  const part = m.part(key);
  if (!part) return null;
  const out = new THREE.Mesh(part.geometry, material);
  if (material === paint && part.ink) out.add(new THREE.Mesh(part.ink, outline));
  return out;
}

/** Letak roda dari tengah badan. Roda motor diatur terpisah karena roda depannya ikut setang. */
const WHEELS: Record<Exclude<VehicleType, "motor">, readonly (readonly [number, number])[]> = {
  suv: [[-0.75, 1.4], [0.75, 1.4], [-0.75, -1.4], [0.75, -1.4]],
  gerobak: [[-0.65, 0], [0.65, 0]],
  perahu: []
};

function factory(type: VehicleType, style: number): () => VehicleModel {
  const m = modelOf<VehicleData>(`${type}:${style}`);
  const { r = 0, x, head } = m.data;
  const fixed = [mesh(m, "badan", paint), mesh(m, "lampu", glowMaterial), mesh(m, "kaca", glass)].filter((q) => q !== null);
  const turning = [mesh(m, "setang", paint), mesh(m, "lampuSetang", glowMaterial)].filter((q) => q !== null);
  const rim = mesh(m, "roda", paint);
  const wheelAt = (wx: number, z: number): THREE.Object3D => {
    const w = rim!.clone();
    w.position.set(wx, r, z);
    return w;
  };
  return () => {
    const root = new THREE.Group();
    root.add(...fixed.map((q) => q.clone()));
    if (type !== "motor") {
      const wheels = WHEELS[type].map(([wx, z]) => wheelAt(x ? Math.sign(wx) * x : wx, z));
      if (wheels.length) root.add(...wheels);
      return { root, steer: null, wheels, wheelRadius: r, headlight: head ? new THREE.Vector3(...head) : null };
    }
    const fork = new THREE.Group();
    fork.position.z = PIVOT;
    const inner = new THREE.Group();
    inner.position.z = -PIVOT;
    fork.add(inner);
    const front = wheelAt(0, MOTOR_WHEEL_Z);
    const rear = wheelAt(0, -MOTOR_WHEEL_Z);
    inner.add(...turning.map((q) => q.clone()), front);
    root.add(rear, fork);
    return { root, steer: fork, wheels: [front, rear], wheelRadius: r, headlight: new THREE.Vector3(0, 0.85, 0.75) };
  };
}

const cache = new Map<string, () => VehicleModel>();

export function makeVehicle(type: VehicleType, style = 0): VehicleModel {
  const s = styleFor(type, style);
  const key = `${type}:${s}`;
  let make = cache.get(key);
  if (!make) cache.set(key, (make = factory(type, s)));
  return make();
}
