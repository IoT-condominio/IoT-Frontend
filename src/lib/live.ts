/**
 * Estado en vivo del edificio. Se carga con /overview y se mantiene al dia por SSE.
 * Regla de interfaz: la web solo muestra lo que el dispositivo confirmó; una orden
 * queda "pendiente" hasta que llega su ack.
 */
import { useEffect } from "react";
import { create } from "zustand";
import { api, API_URL, errorMessage, getTicket } from "./api";
import { queryClient } from "./queryClient";
import { describeEvent, reasonLabel } from "./format";
import type {
  BuildingEvent, Command, Device, DeviceId, GarageState, LightingState, LiveMessage, Overview,
  SecurityState, Stamped,
} from "./types";

export interface Toast {
  id: number;
  tone: "ok" | "error";
  text: string;
}

export interface IntrusionAlert {
  eventId: number;
  at: string;
  captureId: number | null;
  dismissed: boolean;
  heldOpen: boolean;
}

interface LiveStore {
  loaded: boolean;
  loadError: string | null;
  streamConnected: boolean;
  brokerConnected: boolean;
  devices: Partial<Record<DeviceId, Device>>;
  lighting: Stamped<LightingState> | null;
  security: Stamped<SecurityState> | null;
  garage: Stamped<GarageState> | null;
  recentEvents: BuildingEvent[];
  /** clave de UI (p. ej. "room-2-4") -> id del comando pendiente */
  pending: Record<string, string>;
  toasts: Toast[];
  alert: IntrusionAlert | null;

  applyOverview: (o: Overview) => void;
  apply: (msg: LiveMessage) => void;
  toast: (tone: Toast["tone"], text: string) => void;
  dropToast: (id: number) => void;
  dismissAlert: () => void;
}

let toastSeq = 0;

export const useLive = create<LiveStore>((set, get) => ({
  loaded: false,
  loadError: null,
  streamConnected: false,
  brokerConnected: false,
  devices: {},
  lighting: null,
  security: null,
  garage: null,
  recentEvents: [],
  pending: {},
  toasts: [],
  alert: null,

  applyOverview: (o) =>
    set({
      loaded: true,
      loadError: null,
      brokerConnected: o.broker_connected,
      devices: Object.fromEntries(o.devices.map((d) => [d.id, d])),
      lighting: o.states.lighting,
      security: o.states.security,
      garage: o.states.garage,
    }),

  apply: (msg) => {
    switch (msg.kind) {
      case "broker":
        set({ brokerConnected: msg.data.connected });
        break;
      case "device":
        set((s) => ({ devices: { ...s.devices, [msg.data.id]: msg.data } }));
        break;
      case "state": {
        const stamped = { data: msg.data.data, updated_at: msg.data.updated_at };
        set({ [msg.data.key]: stamped } as Partial<LiveStore>);
        if (msg.data.key === "security" && !(msg.data.data as SecurityState).alarm) {
          set((s) => (s.alert ? { alert: null } : {}));
        }
        break;
      }
      case "event": {
        set((s) => ({ recentEvents: [msg.data, ...s.recentEvents].slice(0, 30) }));
        queryClient.invalidateQueries({ queryKey: ["events"] });
        if (msg.data.type === "intrusion") {
          set({ alert: { eventId: msg.data.id, at: msg.data.received_at, captureId: null, dismissed: false,
                         heldOpen: msg.data.data.reason === "held_open" } });
          playAlarmTone();
        }
        if (msg.data.type === "access" && msg.data.data.granted) {
          queryClient.invalidateQueries({ queryKey: ["entries"] });
          get().toast("ok", describeEvent("access", msg.data.data));
        }
        break;
      }
      case "capture": {
        queryClient.invalidateQueries({ queryKey: ["captures"] });
        queryClient.invalidateQueries({ queryKey: ["entries"] });
        const alert = get().alert;
        if (alert && msg.data.event_id === alert.eventId) set({ alert: { ...alert, captureId: msg.data.id } });
        break;
      }
      case "command":
        settleCommand(msg.data);
        break;
    }
  },

  toast: (tone, text) => {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts, { id, tone, text }].slice(-4) }));
    setTimeout(() => get().dropToast(id), tone === "error" ? 7000 : 3500);
  },
  dropToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  dismissAlert: () => set((s) => (s.alert ? { alert: { ...s.alert, dismissed: true } } : {})),
}));

function settleCommand(cmd: Command) {
  if (cmd.status === "pending") return;
  const { pending, toast } = useLive.getState();
  const keys = Object.keys(pending).filter((k) => pending[k] === cmd.id);
  if (keys.length === 0) return;
  const next = { ...pending };
  keys.forEach((k) => delete next[k]);
  useLive.setState({ pending: next });
  if (cmd.status !== "ok") {
    const verb = cmd.status === "timeout" ? "sin respuesta" : "rechazada";
    toast("error", `Orden ${verb}: ${reasonLabel(cmd.reason)}`);
  }
}

/** Envia una orden y marca `keys` como pendientes hasta el ack del dispositivo. */
export async function sendCommand(keys: string[], request: () => Promise<{ command_id: string }>): Promise<boolean> {
  const { toast } = useLive.getState();
  try {
    const { command_id } = await request();
    useLive.setState((s) => {
      const pending = { ...s.pending };
      keys.forEach((k) => (pending[k] = command_id));
      return { pending };
    });
    return true;
  } catch (error) {
    toast("error", errorMessage(error));
    return false;
  }
}

export function usePending(key: string): boolean {
  return useLive((s) => key in s.pending);
}

let audio: AudioContext | null = null;

function playAlarmTone() {
  try {
    audio ??= new AudioContext();
    const ctx = audio;
    [0, 0.45, 0.9].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + offset + 0.3);
      osc.connect(gain).connect(ctx.destination);
      osc.start(ctx.currentTime + offset);
      osc.stop(ctx.currentTime + offset + 0.32);
    });
  } catch {
    /* el navegador bloqueo el audio: el aviso visual basta */
  }
}

/** Carga el estado y abre el SSE; reconecta con un ticket nuevo si se corta. */
export function useLiveConnection(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let source: EventSource | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let closed = false;

    async function resync() {
      try {
        useLive.getState().applyOverview(await api<Overview>("/overview"));
      } catch (error) {
        useLive.setState({ loadError: errorMessage(error) });
      }
    }

    async function connect() {
      if (closed) return;
      try {
        const ticket = await getTicket();
        if (closed) return;
        source = new EventSource(`${API_URL}/api/v1/stream/events?ticket=${encodeURIComponent(ticket)}`);
        source.onopen = () => {
          useLive.setState({ streamConnected: true });
          void resync(); // recupera lo que pasó mientras no habia conexión
        };
        source.onmessage = (e) => {
          try {
            useLive.getState().apply(JSON.parse(e.data) as LiveMessage);
          } catch {
            /* mensaje inválido: se ignora */
          }
        };
        source.onerror = () => {
          source?.close();
          useLive.setState({ streamConnected: false });
          retry = setTimeout(connect, 3000);
        };
      } catch {
        useLive.setState({ streamConnected: false });
        retry = setTimeout(connect, 5000);
      }
    }

    void resync();
    void connect();
    return () => {
      closed = true;
      clearTimeout(retry);
      source?.close();
    };
  }, [enabled]);
}
