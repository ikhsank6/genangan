import { Client, type Room } from "@colyseus/sdk";
import { PROTOCOL_VERSION, RECONNECT_SECONDS } from "../shared/config.ts";
import type { MisiId } from "../shared/map.ts";
import type { ArmadaView, ServerEvents } from "../shared/state.ts";
import { NetError, type Identity, type LeaveReason, type Net, type Session } from "./contracts.ts";

const API = "/api/v1";
const WHO = "armada.sesi";
const LAST = "armada.ruang";
const KICKED = 4100;
const LATENCY_MS = 2000;
const OFFLINE = "Server tidak terjangkau. Periksa internetmu, lalu coba lagi.";

type Saved = Identity & { token: string };
interface LastRoom { token: string; inviteUrl: string; at: number }
type Reservation = Parameters<Client["consumeSeatReservation"]>[0];
interface Seat { code: string; inviteUrl: string; reservation: Reservation }

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Tanpa penyimpanan game tetap jalan, hanya tidak bisa kembali setelah browser ditutup.
  }
}
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function rest<T>(method: string, path: string, body?: object, token?: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API + path, {
      method,
      headers: { "Content-Type": "application/json", "X-Client-Version": PROTOCOL_VERSION, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new NetError("OFFLINE", OFFLINE);
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: { code: string; message: string } }) | null;
  if (res.ok && data) return data;
  if (data?.error?.code) throw new NetError(data.error.code, data.error.message);
  throw new NetError("OFFLINE", OFFLINE);
}

class RoomSession implements Session {
  private readonly room: Room;
  private readonly patchCbs = new Set<() => void>();
  private readonly linkCbs = new Set<(link: "tersambung" | "menyambung") => void>();
  private readonly leaveCbs = new Set<(reason: LeaveReason) => void>();
  private online = true;
  private leaving = false;
  private loaded = -1;
  /** Pemeriksaan berturut-turut tanpa satu patch pun. */
  private silent = 0;
  private readonly timer: ReturnType<typeof setInterval>;

  constructor(room: Room, readonly inviteUrl: string) {
    this.room = room;
    const r = room.reconnection;
    r.maxRetries = 17;
    r.minUptime = 0;
    // Penangkap umum supaya SDK tidak menulis peringatan untuk kejadian yang tidak dipakai layar ini.
    room.onMessage("*", () => undefined);
    room.onStateChange(() => {
      this.silent = 0;
      for (const cb of this.patchCbs) cb();
    });
    room.onDrop(() => this.setOnline(false));
    room.onReconnect(() => {
      this.setOnline(true);
      this.remember();
      if (this.loaded >= 0) room.send("loaded", { pct: this.loaded });
    });
    room.onLeave((code) => {
      clearInterval(this.timer);
      window.removeEventListener("pagehide", this.remember);
      write(LAST, null);
      const reason: LeaveReason = this.leaving ? "keluar" : code === KICKED ? "dikeluarkan" : "terputus";
      for (const cb of this.leaveCbs) cb(reason);
    });
    window.addEventListener("pagehide", this.remember);
    this.timer = setInterval(() => this.beat(), LATENCY_MS);
    this.remember();
  }

  get id(): string { return this.room.sessionId; }
  get code(): string { return this.state.code; }
  get state(): ArmadaView { return this.room.state as ArmadaView; }

  /** Pesan saat terputus dibuang. Mengantrenya membuat input lama terkirim sesudah tersambung lagi. */
  send(type: string, payload: object = {}): void {
    if (type === "loaded") this.loaded = (payload as { pct: number }).pct;
    if (this.online && !this.leaving) this.room.send(type, payload);
  }
  on<K extends keyof ServerEvents>(type: K, cb: (e: ServerEvents[K]) => void): () => void {
    return this.room.onMessage(type as string, cb);
  }
  onPatch(cb: () => void): () => void { return subscribe(this.patchCbs, cb); }
  onLink(cb: (link: "tersambung" | "menyambung") => void): () => void { return subscribe(this.linkCbs, cb); }
  onLeave(cb: (reason: LeaveReason) => void): () => void { return subscribe(this.leaveCbs, cb); }

  async leave(): Promise<void> {
    this.leaving = true;
    // Server yang tidak menjawab tidak boleh menahan pemain di ruang ini.
    await Promise.race([this.room.leave(), wait(1500)]);
  }

  private setOnline(on: boolean): void {
    this.online = on;
    this.silent = 0;
    for (const cb of this.linkCbs) cb(on ? "tersambung" : "menyambung");
  }
  private beat(): void {
    if (!this.online) return;
    this.remember();
    this.room.ping((ms) => this.send("latency", { ms: Math.min(60_000, Math.max(0, ms)) }));
    // State berubah tiap 50 ms, jadi 6 detik sunyi berarti jaringannya mati tanpa pemberitahuan.
    if (++this.silent > 3) this.room.connection.close();
  }
  private remember = (): void => {
    if (this.leaving) return;
    write(LAST, { token: this.room.reconnectionToken, inviteUrl: this.inviteUrl, at: Date.now() } satisfies LastRoom);
  };
}

function subscribe<T>(set: Set<T>, cb: T): () => void {
  set.add(cb);
  return () => set.delete(cb);
}

/** Menunggu state pertama supaya pemakai sesi tidak pernah melihat ruang kosong. */
async function open(joining: Promise<Room>, inviteUrl: string): Promise<Session> {
  const room = await joining;
  const session = new RoomSession(room, inviteUrl);
  const ready = (): boolean => !!session.state?.players?.get(session.id);
  if (!ready()) {
    await new Promise<void>((resolve, reject) => {
      const stop = session.onPatch(() => { if (ready()) done(resolve); });
      const gone = session.onLeave(() => done(() => reject(new NetError("OFFLINE", OFFLINE))));
      const late = setTimeout(() => done(() => { void session.leave(); reject(new NetError("OFFLINE", OFFLINE)); }), 8000);
      function done(then: () => void): void {
        stop();
        gone();
        clearTimeout(late);
        then();
      }
    });
  }
  return session;
}

/** `lastCode`: kode ruang terakhir di browser ini, untuk membedakan alamat ruang sendiri dari undangan teman. */
export function createNet(): Net & { readonly lastCode: string } {
  const client = new Client(`${location.origin}/rt`);
  const lastCode = /[?&]armada=(\w+)/.exec(read<LastRoom>(LAST)?.inviteUrl ?? "")?.[1] ?? "";
  let me = read<Saved>(WHO);
  if (!me?.token || !me.name) me = null;

  const keep = (token: string, p: Identity): Identity => {
    me = { token, id: p.id, name: p.name, color: p.color };
    write(WHO, me);
    return identity()!;
  };
  const identity = (): Identity | null => me && { id: me.id, name: me.name, color: me.color };

  /** Sesi tamu yang sudah dihapus server tidak boleh dicoba terus. */
  const signed = async <T>(run: (token: string) => Promise<T>): Promise<T> => {
    if (!me) throw new NetError("UNAUTHORIZED", "Isi nama dulu.");
    try {
      return await run(me.token);
    } catch (e) {
      if (e instanceof NetError && e.code === "UNAUTHORIZED") {
        me = null;
        write(WHO, null);
      }
      throw e;
    }
  };
  const take = async (path: string, body: object = {}): Promise<Session> => {
    const seat = await signed((token) => rest<Seat>("POST", path, body, token));
    try {
      return await open(client.consumeSeatReservation(seat.reservation), seat.inviteUrl);
    } catch (e) {
      throw e instanceof NetError ? e : new NetError("OFFLINE", "Gagal masuk ke armada. Coba lagi.");
    }
  };

  return {
    lastCode,
    identity,
    async signIn(name, color) {
      if (me) {
        const token = me.token;
        try {
          return keep(token, await signed((t) => rest<Identity>("PATCH", "/me", { name, color }, t)));
        } catch (e) {
          if (!(e instanceof NetError) || e.code !== "UNAUTHORIZED") throw e;
        }
      }
      const made = await rest<{ token: string; player: Identity }>("POST", "/sessions", { name, color });
      return keep(made.token, made.player);
    },
    create: (misi: MisiId) => take("/rooms", { misi }),
    join: (code) => take(`/rooms/${encodeURIComponent(code)}/join`),
    async resume() {
      const last = read<LastRoom>(LAST);
      if (!last?.token || Date.now() - last.at > RECONNECT_SECONDS * 1000) {
        write(LAST, null);
        return null;
      }
      // Setelah muat ulang, server kadang belum sempat mencatat sambungan lama sebagai putus.
      for (let i = 0; i < 4; i++) {
        try {
          return await open(client.reconnect(last.token), last.inviteUrl);
        } catch {
          await wait(350);
        }
      }
      write(LAST, null);
      return null;
    }
  };
}
