import { useSession } from "./session";

export const API_URL = (import.meta.env.VITE_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const FALLBACK: Record<number, string> = {
  401: "Tu sesión venció. Vuelve a entrar.",
  403: "No tienes permiso para esta acción.",
  429: "Demasiados intentos. Espera unos minutos.",
  503: "El broker MQTT no está disponible: la orden no se envió.",
};

function detailOf(body: unknown, status: number): string {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail: unknown }).detail;
    if (typeof detail === "string") return detail;
    if (Array.isArray(detail)) return "Datos inválidos: revisa el formulario.";
  }
  return FALLBACK[status] ?? `Error del servidor (${status})`;
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, headers, ...rest } = init;
  const token = useSession.getState().token;
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/v1${path}`, {
      ...rest,
      headers: {
        ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiError(0, "No hay conexión con el servidor.");
  }

  if (response.status === 401 && token) useSession.getState().logout();
  if (response.status === 204) return undefined as T;

  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, detailOf(body, response.status));
  return body as T;
}

/** Ticket de un solo uso para EventSource e <img>, que no envian cabeceras. */
export async function getTicket(): Promise<string> {
  const { ticket } = await api<{ ticket: string }>("/auth/ticket", { method: "POST" });
  return ticket;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Algo salió mal.";
}
