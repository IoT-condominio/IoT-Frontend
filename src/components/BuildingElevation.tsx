import { sendCommand, useLive } from "../lib/live";
import { api } from "../lib/api";
import type { LightingState } from "../lib/types";

const FLOORS = [4, 3, 2, 1];
const ROOMS = [1, 2, 3, 4, 5];

interface Props {
  lighting: LightingState | null;
  /** true/false para todo el edificio, o una funcion por piso (residentes: solo el suyo). */
  canControl: boolean | ((floor: number) => boolean);
  /** Pisos a dibujar, de arriba abajo. Por defecto los 4. */
  floors?: number[];
  stale?: boolean;
  compact?: boolean;
}

/** Alzado del edificio: cada ventana es un ambiente y se ilumina cuando el LED esta encendido. */
export function BuildingElevation({ lighting, canControl, floors = FLOORS, stale = false, compact = false }: Props) {
  const pending = useLive((s) => s.pending);

  function toggleRoom(floor: number, room: number, on: boolean) {
    void sendCommand([`room-${floor}-${room}`], () =>
      api(`/lighting/floors/${floor}/rooms/${room}`, { method: "PUT", json: { on } }),
    );
  }

  function setFloor(floor: number, on: boolean) {
    const keys = ROOMS.map((r) => `room-${floor}-${r}`);
    void sendCommand(keys, () => api(`/lighting/floors/${floor}`, { method: "PUT", json: { on } }));
  }

  const classes = ["elevation", compact && "elevation--compact", stale && "elevation--stale"].filter(Boolean).join(" ");
  const allowed = (floor: number) => (typeof canControl === "function" ? canControl(floor) : canControl);

  return (
    <div className={classes}>
      <div className="elevation__roof" aria-hidden="true" />
      {floors.map((floor) => {
        const row = lighting?.rooms[floor - 1];
        const rooms = row ?? [];
        const interactive = allowed(floor) && Boolean(row) && !compact;
        const auto = lighting?.mode === "auto" && lighting.floor_auto === floor;
        const lit = rooms.filter(Boolean).length;
        return (
          <div className="floor" key={floor}>
            <div className="floor__tag">
              P{floor}
              {auto && <small>AUTO</small>}
            </div>
            <div className={`floor__slab${auto ? " floor__slab--auto" : ""}`} role="group" aria-label={`Piso ${floor}`}>
              {ROOMS.map((room) => {
                const on = Boolean(rooms[room - 1]);
                const key = `room-${floor}-${room}`;
                return (
                  <button
                    key={room}
                    type="button"
                    className={`window${on ? " window--on" : ""}`}
                    aria-pressed={on}
                    aria-label={`Piso ${floor}, ambiente ${room}: ${on ? "encendido" : "apagado"}`}
                    data-pending={key in pending}
                    disabled={!interactive}
                    onClick={() => toggleRoom(floor, room, !on)}
                  >
                    <span className="window__id">A{room}</span>
                  </button>
                );
              })}
            </div>
            {!compact && (
              <div className="floor__actions">
                <button type="button" className="btn btn--sm btn--ghost" disabled={!interactive || lit === 5}
                        onClick={() => setFloor(floor, true)}>
                  Encender
                </button>
                <button type="button" className="btn btn--sm btn--ghost" disabled={!interactive || lit === 0}
                        onClick={() => setFloor(floor, false)}>
                  Apagar
                </button>
              </div>
            )}
          </div>
        );
      })}
      <div className="elevation__ground" aria-hidden="true" />
    </div>
  );
}
