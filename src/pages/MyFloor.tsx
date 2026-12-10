import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowUpToLine, DoorOpen, Moon } from "lucide-react";
import { api } from "../lib/api";
import { sendCommand, useLive, usePending } from "../lib/live";
import { floorName, useSession } from "../lib/session";
import { clock, describeEvent, GARAGE_LABEL, stamp } from "../lib/format";
import type { BuildingEvent, Entry } from "../lib/types";
import { BuildingElevation } from "../components/BuildingElevation";
import { Empty, Note, PageHead, Skeleton } from "../components/ui";
import { EntryGrid } from "./Entries";
import { EventMark } from "./Events";

/** Panel del residente: su piso, la puerta principal y la cochera. Nada más del edificio. */
export function MyFloor() {
  const user = useSession((s) => s.user);
  const { loaded, loadError, lighting, security, garage, devices, brokerConnected } = useLive();
  const doorPending = usePending("door");
  const garagePending = usePending("garage");
  const floor = user?.floor ?? 0;

  const entries = useQuery({ queryKey: ["entries", "mine"], queryFn: () => api<Entry[]>("/security/entries?limit=4") });
  const activity = useQuery({ queryKey: ["events", "mine"], queryFn: () => api<BuildingEvent[]>("/events?limit=8") });

  if (!loaded) {
    return (<><PageHead title={floorName(floor)} />{loadError ? <Note tone="error">{loadError}</Note> : <Skeleton lines={6} />}</>);
  }

  const sec = security?.data;
  const pos = garage?.data.state;
  const rooms = lighting?.data.rooms[floor - 1] ?? null;
  const lit = rooms ? rooms.filter(Boolean).length : 0;
  const secOnline = Boolean(devices.sec01?.online) && brokerConnected;
  const litOnline = Boolean(devices.lit01?.online) && brokerConnected;
  const moving = pos === "opening" || pos === "closing";

  const openDoor = () => void sendCommand(["door"], () => api("/security/door/open", { method: "POST" }));
  const garageCmd = (action: "open" | "close") =>
    void sendCommand(["garage"], () => api("/garage/commands", { method: "POST", json: { action } }));
  const leaveHome = () => {
    const keys = [1, 2, 3, 4, 5].map((r) => `room-${floor}-${r}`);
    void sendCommand(keys, () => api(`/lighting/floors/${floor}`, { method: "PUT", json: { on: false } }));
  };

  return (
    <>
      <PageHead title={floorName(floor)} meta={`Hola, ${user?.username}. Controlas tu piso, la puerta principal y la cochera.`} />

      <div className="readouts" style={{ marginBottom: 28 }}>
        <div className={`readout${sec?.door === "open" ? " readout--warn" : ""}`}>
          <div className="label">Puerta principal</div>
          <div className="readout__value">{sec ? (sec.door === "open" ? "Abierta" : "Cerrada") : "—"}</div>
          <div className="readout__sub">{sec?.window ? "Acceso autorizado: 10 s para entrar" : security ? `desde ${clock(security.updated_at)}` : ""}</div>
        </div>
        <div className={`readout${sec?.alarm ? " readout--alarm" : ""}`}>
          <div className="label">Alarma</div>
          <div className="readout__value">{sec ? (sec.alarm ? "Sonando" : "Vigilando") : "—"}</div>
          <div className="readout__sub">{sec?.alarm ? "Administración ya fue avisada" : "Sin incidentes"}</div>
        </div>
        <div className="readout">
          <div className="label">Cochera</div>
          <div className="readout__value">{pos ? GARAGE_LABEL[pos] : "—"}</div>
          <div className="readout__sub">{garage ? `desde ${clock(garage.updated_at)}` : "Sin datos"}</div>
        </div>
        <div className="readout">
          <div className="label">Luces de tu piso</div>
          <div className="readout__value"><span className="mono">{lit}</span> <span className="muted">/ 5</span></div>
          <div className="readout__sub">{lighting?.data.mode === "auto" ? "Edificio en modo automático" : "Manual"}</div>
        </div>
      </div>

      {!secOnline && <Note tone="warn">La puerta y la cochera no están conectadas ahora: no se pueden enviar órdenes.</Note>}

      <div className="grid-2">
        <div>
          <section className="section">
            <div className="section__head"><h2>Accesos</h2></div>
            <div className="actions-grid">
              <div className="action-tile">
                <DoorOpen aria-hidden="true" />
                <div>
                  <strong>Puerta principal</strong>
                  <p className="muted">Ábrela para ti o para una visita: queda registrada con foto.</p>
                </div>
                <button type="button" className="btn btn--solid" data-pending={doorPending}
                        disabled={!secOnline || doorPending || Boolean(sec?.window)} onClick={openDoor}>
                  {doorPending ? "Esperando…" : sec?.window ? "Abierta: pasa ahora" : "Abrir puerta"}
                </button>
              </div>
              <div className="action-tile">
                <span className="garage-mini" data-pos={pos} aria-hidden="true" />
                <div>
                  <strong>Cochera · {pos ? GARAGE_LABEL[pos] : "—"}</strong>
                  <p className="muted">{moving ? "En movimiento…" : "Recorrido de unos 1,5 s."}</p>
                </div>
                <div className="action-tile__row">
                  <button type="button" className="btn" disabled={!secOnline || moving || garagePending || pos === "open"}
                          onClick={() => garageCmd("open")}><ArrowUpToLine aria-hidden="true" />Abrir</button>
                  <button type="button" className="btn" disabled={!secOnline || moving || garagePending || pos === "closed"}
                          onClick={() => garageCmd("close")}><ArrowDownToLine aria-hidden="true" />Cerrar</button>
                </div>
              </div>
            </div>
          </section>

          <section className="section">
            <div className="section__head">
              <h2>Luces de {floorName(floor).toLowerCase()}</h2>
              <button type="button" className="btn btn--sm btn--ghost" disabled={!litOnline || lit === 0} onClick={leaveHome}>
                <Moon aria-hidden="true" /> Salgo de casa: apagar todo
              </button>
            </div>
            {lighting ? (
              <BuildingElevation lighting={lighting.data} floors={[floor]} stale={!devices.lit01?.online}
                                 canControl={(f) => f === floor && litOnline} />
            ) : (
              <Empty title="La iluminación todavía no reportó su estado." />
            )}
          </section>
        </div>

        <div>
          <section className="section">
            <div className="section__head"><h2>Últimas entradas</h2><Link to="/entradas" className="label">Ver todas →</Link></div>
            {entries.isLoading ? <Skeleton lines={3} /> : !entries.data?.length ? (
              <Empty title="Aún no hay entradas de tu piso." />
            ) : (
              <EntryGrid entries={entries.data} />
            )}
          </section>
          <section className="section">
            <div className="section__head"><h2>Actividad</h2><Link to="/registro" className="label">Registro →</Link></div>
            {activity.isLoading ? <Skeleton lines={4} /> : !activity.data?.length ? (
              <Empty title="Sin actividad todavía." />
            ) : (
              <ul className="log">
                {activity.data.map((e) => (
                  <li key={e.id}>
                    <time dateTime={e.received_at}>{stamp(e.received_at)}</time>
                    <EventMark event={e} />
                    <span>{describeEvent(e.type, e.data)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
