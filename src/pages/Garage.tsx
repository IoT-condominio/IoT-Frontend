import { ArrowDownToLine, ArrowUpToLine } from "lucide-react";
import { api } from "../lib/api";
import { sendCommand, useLive } from "../lib/live";
import { canOperate, useSession } from "../lib/session";
import { ago, clock, GARAGE_LABEL } from "../lib/format";
import { Empty, Note, PageHead } from "../components/ui";

export function Garage() {
  const user = useSession((s) => s.user);
  const garage = useLive((s) => s.garage);
  const device = useLive((s) => s.devices.sec01);
  const waiting = useLive((s) => "garage" in s.pending);
  const broker = useLive((s) => s.brokerConnected);

  const pos = garage?.data.state;
  const moving = pos === "opening" || pos === "closing";
  const canControl = canOperate(user) && Boolean(device?.online) && broker && !moving && !waiting;

  function command(action: "open" | "close") {
    void sendCommand(["garage"], () => api("/garage/commands", { method: "POST", json: { action } }));
  }

  return (
    <>
      <PageHead title="Cochera" meta={garage ? `Último cambio ${clock(garage.updated_at)}` : undefined} />
      {!canOperate(user) && <Note>Solo lectura: con el rol Visor no puedes mover el portón.</Note>}
      {device && !device.online && <Note tone="warn">sec01 sin conexión (visto {ago(device.last_seen)}): no se pueden enviar órdenes.</Note>}

      {!garage ? (
        <Empty title="La cochera aún no reportó su estado.">Al encender, el ESP32 cierra el portón y publica su posición.</Empty>
      ) : (
        <div className="garage">
          <div className="garage__frame" aria-hidden="true">
            <div className="garage__door" data-pos={pos} />
          </div>
          <div>
            <div className="label">Portón</div>
            <div className="garage__state" aria-live="polite">{GARAGE_LABEL[pos ?? "closed"]}</div>
            <p className="muted" style={{ marginTop: 6 }}>
              {moving ? "En movimiento: las órdenes se ignoran hasta que termine." : waiting ? "Esperando confirmación del ESP32…" : "Recorrido de ~1,5 s."}
            </p>
            <div className="garage__controls">
              <button type="button" className="btn btn--solid" disabled={!canControl || pos === "open"} onClick={() => command("open")}>
                <ArrowUpToLine aria-hidden="true" /> Abrir
              </button>
              <button type="button" className="btn" disabled={!canControl || pos === "closed"} onClick={() => command("close")}>
                <ArrowDownToLine aria-hidden="true" /> Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
