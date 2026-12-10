import { api } from "../lib/api";
import { sendCommand, useLive } from "../lib/live";
import { canOperate, useSession } from "../lib/session";
import { ago, clock } from "../lib/format";
import { BuildingElevation } from "../components/BuildingElevation";
import { Empty, Note, PageHead, Skeleton } from "../components/ui";

export function Lighting() {
  const user = useSession((s) => s.user);
  const lighting = useLive((s) => s.lighting);
  const device = useLive((s) => s.devices.lit01);
  const loaded = useLive((s) => s.loaded);
  const pending = useLive((s) => s.pending);
  const broker = useLive((s) => s.brokerConnected);
  const canControl = canOperate(user) && Boolean(device?.online) && broker;

  if (!loaded) return (<><PageHead title="Iluminación" /><Skeleton lines={8} /></>);

  const state = lighting?.data;
  const lit = state?.rooms.flat().filter(Boolean).length ?? 0;

  function setAll(on: boolean) {
    const keys = [1, 2, 3, 4].flatMap((f) => [1, 2, 3, 4, 5].map((r) => `room-${f}-${r}`));
    void sendCommand(keys, () => api("/lighting/all", { method: "PUT", json: { on } }));
  }

  function setMode(mode: "auto" | "manual") {
    void sendCommand(["mode"], () => api("/lighting/mode", { method: "PUT", json: { mode } }));
  }

  return (
    <>
      <PageHead
        title="Iluminación"
        meta={state ? <><span className="mono">{lit}</span> de 20 ambientes encendidos · actualizado {clock(lighting?.updated_at)}</> : "Sin estado"}
      >
        <div className="segmented" role="group" aria-label="Modo">
          <button type="button" aria-pressed={state?.mode === "auto"} disabled={!canControl || "mode" in pending}
                  onClick={() => setMode("auto")}>Automático</button>
          <button type="button" aria-pressed={state?.mode === "manual"} disabled={!canControl || "mode" in pending}
                  onClick={() => setMode("manual")}>Manual</button>
        </div>
        <button type="button" className="btn" disabled={!canControl || lit === 20} onClick={() => setAll(true)}>Todo encendido</button>
        <button type="button" className="btn" disabled={!canControl || lit === 0} onClick={() => setAll(false)}>Todo apagado</button>
      </PageHead>

      {!canOperate(user) && <Note>Solo lectura: con el rol Visor puedes ver el estado pero no cambiarlo.</Note>}
      {device && !device.online && (
        <Note tone="warn">
          El módulo lit01 está sin conexión (visto {ago(device.last_seen)}). Se muestra el último estado que confirmó.
        </Note>
      )}
      {state?.mode === "auto" && canControl && (
        <Note>Modo automático: cada piso se enciende 30 s por turno. Cualquier cambio manual pasa a modo manual.</Note>
      )}

      {state ? (
        <>
          <BuildingElevation lighting={state} canControl={canControl} stale={!device?.online} />
          <div className="legend">
            <span><i className="lg-on" />Encendido</span>
            <span><i className="lg-off" />Apagado</span>
            <span><i className="lg-pending" />Esperando confirmación del ESP32</span>
          </div>
        </>
      ) : (
        <Empty title="Todavía no hay estado de iluminación.">
          Cuando el ESP32 lit01 se conecte al broker, el edificio aparecerá aquí.
        </Empty>
      )}
    </>
  );
}
