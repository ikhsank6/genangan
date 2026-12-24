import * as THREE from "three";
import { colorHex, HELP_RANGE, SHIELD, VEHICLES } from "../shared/config.ts";
import { clamp, FINISH_S, nextSafePost, SAFE_POSTS, sectorAt, toRoute } from "../shared/map.ts";
import type { RideBody } from "../shared/ride.ts";
import type { ArmadaView, PlayerView } from "../shared/state.ts";
import type { HudModel, HudTag, HudTeam, TagMark, Voice } from "./contracts.ts";
import type { Rider } from "./rider.ts";

const LAST_POST = SAFE_POSTS[SAFE_POSTS.length - 1];
/** Selisih jarak yang masih disebut dekat, dalam meter. */
const NEARBY = 6;

export interface HudSource {
  state: ArmadaView;
  me: PlayerView;
  /** Keadaan kendaraan sendiri dari tebakan. */
  body: RideBody;
  self: Rider;
  riders: ReadonlyMap<string, Rider>;
  voice: Voice | null;
  muted: ReadonlySet<string>;
  link: HudModel["link"];
  elapsed: number;
  camera: THREE.PerspectiveCamera;
  /** Tokoh sedang di panggung lobi, jadi tidak ada nama di atas kepala. */
  staged: boolean;
}

/** Teman mogok terdekat yang masih terjangkau tombol E. */
export function stalledNear(s: ArmadaView, me: PlayerView): PlayerView | null {
  let best: PlayerView | null = null;
  let reach = HELP_RANGE;
  s.players.forEach((p) => {
    const far = Math.hypot(p.x - me.x, p.z - me.z);
    if (p.id === me.id || p.mode !== "mogok" || far >= reach) return;
    best = p;
    reach = far;
  });
  return best;
}

export function hudModel(q: HudSource): HudModel {
  const { state: s, me, body, self } = q;
  const at = toRoute(self.at.x, self.at.z);
  const post = nextSafePost(at.s);
  const playing = s.phase === "playing";
  const friend = playing ? stalledNear(s, me) : null;
  return {
    place: sectorAt(at.s).name,
    next: at.s < LAST_POST.from ? { name: post.name, meters: Math.max(0, Math.round(post.s - at.s)) } : null,
    progress: clamp(at.s / FINISH_S, 0, 1),
    elapsedMs: q.elapsed,
    countdownMs: s.countdownMs,
    lastCallMs: s.lastCallMs,
    vehicle: me.pick,
    depth: self.depth(q.elapsed),
    limit: VEHICLES[me.pick].limit,
    wet: body.wet,
    speed: Math.abs(self.at.speed) * 3.6,
    mode: body.mode,
    shield: Math.min(SHIELD.kresek, self.sealed),
    prompt: !playing ? null : body.mode === "mogok" ? { kind: "hidupkan" } : friend ? { kind: "bantu", name: friend.name } : null,
    score: s.score,
    total: s.total,
    arrivedMs: me.arrivedMs,
    team: team(q, at.s),
    tags: q.staged ? [] : tags(q),
    mic: q.voice?.status ?? "tidak-ada",
    link: q.link,
    marks: marks(s, me)
  };
}

function team(q: HudSource, mine: number): HudTeam[] {
  const out: HudTeam[] = [];
  q.state.players.forEach((p) => out.push({
    id: p.id, name: p.name, color: colorHex(p.color), doing: doing(p, q, mine), ping: p.ping, lost: p.status === "putus",
    speaking: q.voice?.speaking(p.id) ?? false, muted: q.muted.has(p.id), me: p.id === q.me.id, mood: q.riders.get(p.id)?.mood ?? "biasa"
  }));
  return out;
}

function doing(p: PlayerView, q: HudSource, mine: number): string {
  if (p.status === "putus") return `menyambung ulang ${p.timer} dtk`;
  if (p.status === "memuat") return `memuat ${p.loadPct}%`;
  if (q.state.phase !== "playing") return "di Pos Siaga";
  if (p.arrivedMs) return "sudah sampai";
  if (p.mode === "mogok") return "mogok";
  if (p.mode === "nyangkut") return "masuk lubang";
  if (p.id === q.me.id) return "melaju";
  const gap = Math.round(toRoute(p.x, p.z).s - mine);
  return Math.abs(gap) < NEARBY ? "di dekatmu" : gap > 0 ? `di depan ${gap} m` : `di belakang ${-gap} m`;
}

const point = new THREE.Vector3();
function tags(q: HudSource): HudTag[] {
  const out: HudTag[] = [];
  q.state.players.forEach((p) => {
    const r = q.riders.get(p.id);
    // Nama sendiri hanya muncul saat sedang bicara lewat frasa atau obrolan.
    if (!r || (p.id === q.me.id && r.sayFor <= 0)) return;
    const mark: TagMark = p.arrivedMs ? "sampai" : p.mode === "mogok" ? "mogok" : p.mode === "nyangkut" ? "nyangkut" : q.voice?.speaking(p.id) ? "bicara" : "";
    r.top(point);
    out.push({
      id: p.id, name: p.name, color: colorHex(p.color), ...project(point, q.camera),
      distance: Math.hypot(r.at.x - q.self.at.x, r.at.z - q.self.at.z), mark, say: r.sayFor > 0 ? r.say : ""
    });
  });
  return out;
}

/** Titik dunia ke piksel. Yang di luar layar dijepit ke tepi dengan arah panahnya. */
function project(p: THREE.Vector3, camera: THREE.PerspectiveCamera): { x: number; y: number; edge: number | null } {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const v = p.clone().applyMatrix4(camera.matrixWorldInverse);
  const behind = v.z > -0.1;
  v.applyMatrix4(camera.projectionMatrix);
  const flip = behind ? -1 : 1;
  const x = (v.x * flip * 0.5 + 0.5) * w;
  const y = (-v.y * flip * 0.5 + 0.5) * h;
  const pad = Math.min(56, w * 0.09);
  if (!behind && x > pad && x < w - pad && y > pad && y < h - pad) return { x, y, edge: null };
  const dx = x - w / 2;
  const dy = behind ? Math.abs(y - h / 2) + h * 0.1 : y - h / 2;
  const k = Math.min((w / 2 - pad) / (Math.abs(dx) || 1), (h / 2 - pad) / (Math.abs(dy) || 1));
  return { x: w / 2 + dx * k, y: h / 2 + dy * k, edge: Math.atan2(dy, dx) };
}

function marks(s: ArmadaView, me: PlayerView): HudModel["marks"] {
  const out: HudModel["marks"][number][] = [];
  s.players.forEach((p) => out.push({ id: p.id, kind: p.id === me.id ? "saya" : "teman", ...toRoute(p.x, p.z), color: colorHex(p.color), name: p.name }));
  return out;
}
