import { schema, t, type SchemaType } from "@colyseus/schema";

export const PlayerState = schema({
  id: t.string(), name: t.string(), color: t.string(), status: t.string(), loadPct: t.uint8(), pick: t.string(), style: t.uint8(),
  x: t.float32(), z: t.float32(), yaw: t.float32(), speed: t.float32(), steer: t.float32(), y: t.float32(), vy: t.float32(),
  mode: t.string(), wet: t.float32(), hold: t.float32(), shield: t.float32(), haul: t.float32(), items: t.uint16(), points: t.uint32(), combo: t.uint8(), arrivedMs: t.uint32(),
  seq: t.uint32(), ping: t.uint16(), timer: t.uint8()
}, "PlayerState");
export type PlayerState = SchemaType<typeof PlayerState>;

export const DebrisState = schema({ id: t.string(), x: t.float32(), z: t.float32(), yaw: t.float32() }, "DebrisState");
export const ItemState = schema({ id: t.string(), kind: t.string(), x: t.float32(), z: t.float32(), y: t.float32(), taken: t.boolean() }, "ItemState");
export const HazardState = schema({ id: t.string(), x: t.float32(), z: t.float32() }, "HazardState");

export const ArmadaState = schema({
  phase: t.string(), misi: t.string(), code: t.string(), name: t.string(), isPrivate: t.boolean(), hostId: t.string(), tick: t.uint32(), elapsedMs: t.uint32(),
  countdownMs: t.uint16(), lastCallMs: t.uint32(), cat: t.boolean(),
  players: t.map(PlayerState), items: t.map(ItemState), debris: t.map(DebrisState),
  // Lubang hanya dikirim ke pemain yang sudah cukup dekat, lewat StateView.
  hazards: t.map(HazardState).view()
}, "ArmadaState");
export type ArmadaState = SchemaType<typeof ArmadaState>;
