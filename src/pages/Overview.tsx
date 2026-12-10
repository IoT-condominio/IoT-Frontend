import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useLive } from "../lib/live";
import type { BuildingEvent } from "../lib/types";
import { ago, describeEvent, DEVICE_NAME, GARAGE_LABEL, clock } from "../lib/format";
import { BuildingElevation } from "../components/BuildingElevation";
import { Empty, Note, PageHead, Skeleton } from "../components/ui";
import { EventMark } from "./Events";

export function Overview() {
  const { loaded, loadError, lighting, security, garage, devices } = useLive();
  // La lista se inválida con cada evento SSE (ver lib/live.ts), asi que se mantiene al dia.
  const recent = useQuery({ queryKey: ["events", "recent"], queryFn: () => api<BuildingEvent[]>("/events?limit=8") });
  const recentEvents = recent.data ?? [];

  if (!loaded) {
    return (
      <>
        <PageHead title="Resumen" />
        {loadError ? <Note tone="error">{loadError}</Note> : <Skeleton lines={6} />}
      </>
    );
  }

  const lit = lighting?.data.rooms.flat().filter(Boolean).length ?? 0;
  const sec = security?.data;
  const deviceList = Object.values(devices);
  const online = deviceList.filter((d) => d?.online).length;

  return (
    <>
      <PageHead title="Resumen" meta={`${online} de ${deviceList.length} dispositivos en línea`} />

      <div className="readouts" style={{ marginBottom: 32 }}>
        <div className={`readout${sec?.alarm ? " readout--alarm" : ""}`}>
          <div className="label">Alarma</div>
          <div className="readout__value">{sec ? (sec.alarm ? "Sonando" : "Vigilando") : "—"}</div>
          <div className="readout__sub">{sec ? `${sec.cards} tarjetas registradas` : "Sin datos de sec01"}</div>
        </div>
        <div className={`readout${sec?.door === "open" ? " readout--warn" : ""}`}>
          <div className="label">Puerta principal</div>
          <div className="readout__value">{sec ? (sec.door === "open" ? "Abierta" : "Cerrada") : "—"}</div>
          <div className="readout__sub">{sec?.window ? "Acceso autorizado en curso" : security ? `desde ${clock(security.updated_at)}` : ""}</div>
        </div>
        <div className="readout">
          <div className="label">Cochera</div>
          <div className="readout__value">{garage ? GARAGE_LABEL[garage.data.state] : "—"}</div>
          <div className="readout__sub">{garage ? `desde ${clock(garage.updated_at)}` : "Sin datos"}</div>
        </div>
        <div className="readout">
          <div className="label">Luces</div>
          <div className="readout__value"><span className="mono">{lit}</span> <span className="muted">/ 20</span></div>
          <div className="readout__sub">{lighting ? (lighting.data.mode === "auto" ? `Automático · piso ${lighting.data.floor_auto}` : "Manual") : "Sin datos"}</div>
        </div>
      </div>

      <div className="grid-2">
        <section className="section">
          <div className="section__head">
            <h2>Iluminación</h2>
            <Link to="/iluminacion" className="label">Controlar →</Link>
          </div>
          {lighting ? (
            <BuildingElevation lighting={lighting.data} canControl={false} compact stale={!devices.lit01?.online} />
          ) : (
            <Empty title="El módulo de iluminación aún no reportó su estado.">Enciende el ESP32 lit01 y espera unos segundos.</Empty>
          )}
        </section>

        <div>
          <section className="section">
            <div className="section__head"><h2>Actividad reciente</h2><Link to="/registro" className="label">Ver todo →</Link></div>
            {recent.isLoading ? <Skeleton lines={4} /> : recentEvents.length === 0 ? (
              <Empty title="Todavía no hay actividad registrada." />
            ) : (
              <ul className="log">
                {recentEvents.slice(0, 8).map((e) => (
                  <li key={e.id}>
                    <time dateTime={e.received_at}>{clock(e.received_at)}</time>
                    <EventMark event={e} />
                    <span>{describeEvent(e.type, e.data)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="section">
            <div className="section__head"><h2>Dispositivos</h2><Link to="/dispositivos" className="label">Detalle →</Link></div>
            <ul className="log">
              {deviceList.map((d) => d && (
                <li key={d.id}>
                  <span className="mono" style={{ fontSize: 12 }}>{d.id}</span>
                  <span className={`dot ${d.online ? "dot--on" : "dot--off"}`} />
                  <span>{DEVICE_NAME[d.id]} <span className="muted">· {d.online ? "en línea" : `visto ${ago(d.last_seen)}`}</span></span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
