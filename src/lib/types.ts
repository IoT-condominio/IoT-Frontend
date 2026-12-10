export type Role = "admin" | "guard" | "resident";

/** Piso 1 = recepción; los residentes viven en el 2, 3 o 4. */
export const RESIDENT_FLOORS = [2, 3, 4] as const;

export interface User {
  id: number;
  username: string;
  role: Role;
  floor: number | null;
  active: boolean;
  has_pin: boolean;
  created_at: string;
}

export type DeviceId = "sec01" | "lit01" | "cam01";

export interface Device {
  id: DeviceId;
  online: boolean;
  last_seen: string | null;
  ip: string | null;
  fw: string | null;
  rssi: number | null;
  uptime_ms: number | null;
}

export interface LightingState {
  mode: "auto" | "manual";
  floor_auto: number;
  /** rooms[piso-1][ambiente-1] = 0 | 1. Al residente le llegan los otros pisos como null. */
  rooms: (number[] | null)[];
}

export interface SecurityState {
  door: "open" | "closed";
  alarm: boolean;
  window: boolean; // ventana de 10 s tras una tarjeta válida
  cards: number;
}

export type GaragePosition = "closed" | "opening" | "open" | "closing";

export interface GarageState {
  state: GaragePosition;
}

export interface Stamped<T> {
  data: T;
  updated_at: string;
}

export interface Overview {
  broker_connected: boolean;
  devices: Device[];
  states: {
    lighting: Stamped<LightingState> | null;
    security: Stamped<SecurityState> | null;
    garage: Stamped<GarageState> | null;
  };
}

export type CommandStatus = "pending" | "ok" | "rejected" | "error" | "timeout";

export interface Command {
  id: string;
  device_id: DeviceId;
  action: string;
  params: Record<string, unknown>;
  user_id: number | null;
  status: CommandStatus;
  reason: string | null;
  created_at: string;
  acked_at: string | null;
}

export interface BuildingEvent {
  id: number;
  device_id: DeviceId;
  type: string;
  data: Record<string, unknown>;
  received_at: string;
  user_id: number | null;
  floor: number | null;
}

export interface Capture {
  id: number;
  created_at: string;
  reason: "manual" | "intrusion" | "entry";
  event_id: number | null;
  size: number;
}

export interface CameraStatus {
  online: boolean;
  streaming: boolean;
  last_frame_at: string | null;
}

export interface Card {
  uid: string;
  name: string;
  created_at: string;
  user_id: number | null;
  active: boolean;
}

export interface CardsChange {
  cards: Card[];
  synced: boolean;
}

export interface Account {
  user: User;
  cards: Card[];
}

export interface Entry {
  event_id: number;
  at: string;
  name: string | null;
  via: "card" | "web";
  user_id: number | null;
  floor: number | null;
  capture_id: number | null;
}

export interface EntryCount {
  key: string; // AAAA-MM-DD u hora "00".."23"
  floor: number | null;
  count: number;
}

export interface EntryStats {
  days: number;
  by_day: EntryCount[];
  by_hour: EntryCount[];
}

export type LiveMessage =
  | { kind: "broker"; data: { connected: boolean } }
  | { kind: "device"; data: Device }
  | { kind: "state"; data: { key: "lighting" | "security" | "garage"; data: unknown; updated_at: string } }
  | { kind: "event"; data: BuildingEvent }
  | { kind: "command"; data: Command }
  | { kind: "capture"; data: Capture };
