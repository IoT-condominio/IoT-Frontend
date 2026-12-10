const timeFmt = new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const dateFmt = new Intl.DateTimeFormat("es", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export function clock(iso: string | null | undefined): string {
  return iso ? timeFmt.format(new Date(iso)) : "—";
}

export function stamp(iso: string | null | undefined): string {
  if (!iso) return "—";
  const date = new Date(iso);
  const today = new Date().toDateString() === date.toDateString();
  return today ? timeFmt.format(date) : dateFmt.format(date);
}

export function ago(iso: string | null | undefined): string {
  if (!iso) return "nunca";
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 10) return "ahora";
  if (s < 60) return `hace ${s} s`;
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  return stamp(iso);
}

export function uptime(ms: number | null): string {
  if (ms == null) return "—";
  const m = Math.floor(ms / 60000);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h} h ${m % 60} min` : `${Math.floor(h / 24)} d`;
}

export const DEVICE_NAME: Record<string, string> = {
  sec01: "Seguridad y cochera",
  lit01: "Iluminación",
  cam01: "Cámara",
};

export const GARAGE_LABEL: Record<string, string> = {
  closed: "Cerrado",
  opening: "Abriendo",
  open: "Abierto",
  closing: "Cerrando",
};

const REASON_LABEL: Record<string, string> = {
  already_open: "ya estaba abierto",
  already_closed: "ya estaba cerrado",
  busy: "el portón está en movimiento",
  not_active: "la alarma no estaba activa",
  invalid_param: "parámetro inválido",
  no_ack: "el dispositivo no respondió",
  broker_unavailable: "broker no disponible",
  camera_error: "falló la cámara",
  upload_failed: "no se pudo subir la foto",
};

export function reasonLabel(reason: string | null): string {
  return reason ? (REASON_LABEL[reason] ?? reason) : "sin detalle";
}

function onOff(params: Record<string, unknown>): string {
  return params.state ? "encendió" : "apagó";
}

/** Frase para una orden dada desde la web (evento tipo "command"). */
export function describeAction(data: Record<string, unknown>): string {
  const by = String(data.by ?? "alguien");
  const p = (data.params ?? {}) as Record<string, unknown>;
  switch (data.action) {
    case "set_room": return `${by} ${onOff(p)} el ambiente ${String(p.room)} del piso ${String(p.floor)}`;
    case "set_floor": return `${by} ${onOff(p)} todo el piso ${String(p.floor)}`;
    case "set_all": return `${by} ${onOff(p)} todo el edificio`;
    case "set_mode": return `${by} pasó la iluminación a modo ${p.mode === "auto" ? "automático" : "manual"}`;
    case "garage_open": return `${by} abrió la cochera`;
    case "garage_close": return `${by} cerró la cochera`;
    case "open_door": return `${by} abrió la puerta principal desde la web`;
    case "silence_alarm": return `${by} desactivó la alarma`;
    default: return `${by}: ${String(data.action)}`;
  }
}

/** Frase corta para la bitacora. */
export function describeEvent(type: string, data: Record<string, unknown>): string {
  switch (type) {
    case "command":
      return describeAction(data);
    case "access":
      if (data.granted && data.via === "web") return `Entrada abierta desde la web por ${String(data.name ?? "—")}`;
      return data.granted
        ? `Entrada de ${String(data.name ?? data.uid)}`
        : `Tarjeta no registrada ${String(data.uid ?? "")}`;
    case "door":
      return data.state === "open"
        ? data.authorized ? "Puerta abierta con tarjeta" : "Puerta abierta"
        : "Puerta cerrada";
    case "intrusion":
      return data.reason === "held_open"
        ? "Alarma: la puerta quedó abierta demasiado tiempo"
        : "Intrusión: puerta abierta sin tarjeta";
    case "alarm":
      return data.active ? "Alarma activada" : `Alarma desactivada${data.by ? ` por ${String(data.by)}` : ""}`;
    case "garage":
      return `Cochera: ${GARAGE_LABEL[String(data.state)] ?? String(data.state)}`;
    case "boot":
      return "Dispositivo reiniciado";
    default:
      return type;
  }
}
