import { schema, t, type SchemaType } from "@colyseus/schema";

export const PlayerState = schema({
  id: t.string(), name: t.string(), color: t.string(), status: t.string(), loadPct: t.uint8(), ready: t.boolean(), pick: t.string(), style: t.uint8(),
  toolA: t.string(), toolB: t.string(), slot: t.uint8(), markersLeft: t.uint8(), light: t.boolean(),
  x: t.float32(), z: t.float32(), yaw: t.float32(), anim: t.string(), action: t.string(), targetId: t.string(),
  vehicleId: t.string(), seat: t.int8(), seq: t.uint32(), ping: t.uint16(), timer: t.uint8(), ropeFrom: t.string(), carryId: t.string()
}, "PlayerState");
export type PlayerState = SchemaType<typeof PlayerState>;

export const VehicleState = schema({
  id: t.string(), type: t.string(), style: t.uint8(), x: t.float32(), z: t.float32(), yaw: t.float32(), speed: t.float32(), engine: t.string(),
  wet: t.uint8(), damage: t.uint8(), throttle: t.float32(), stuck: t.boolean(), effort: t.uint8(), pushers: t.uint8(),
  driverId: t.string(), towedBy: t.string(), cargoId: t.string(), carrierId: t.string(),
  tilt: t.float32(), flipped: t.boolean(), slipping: t.boolean()
}, "VehicleState");
export type VehicleState = SchemaType<typeof VehicleState>;

export const MarkerState = schema({ id: t.string(), x: t.float32(), z: t.float32(), ownerId: t.string() }, "MarkerState");
export const DebrisState = schema({ id: t.string(), kind: t.string(), x: t.float32(), z: t.float32(), yaw: t.float32() }, "DebrisState");
export const ItemState = schema({
  id: t.string(), kind: t.string(), name: t.string(), x: t.float32(), z: t.float32(), holderId: t.string(), delivered: t.boolean()
}, "ItemState");
export const HazardState = schema({ id: t.string(), x: t.float32(), z: t.float32(), revealed: t.boolean() }, "HazardState");

export const ArmadaState = schema({
  phase: t.string(), code: t.string(), name: t.string(), isPrivate: t.boolean(), hostId: t.string(), tick: t.uint32(), elapsedMs: t.uint32(),
  countdownMs: t.uint16(), sector: t.uint8(), stalls: t.uint16(), minPlayers: t.uint8(),
  players: t.map(PlayerState), vehicles: t.map(VehicleState), markers: t.map(MarkerState), debris: t.map(DebrisState),
  // Lubang hanya dikirim ke pemain yang berhak lewat StateView.
  hazards: t.map(HazardState).view(),
  items: t.map(ItemState), money: t.uint32(), upgrades: t.string()
}, "ArmadaState");
export type ArmadaState = SchemaType<typeof ArmadaState>;
