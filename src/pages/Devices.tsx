import { useLive } from "../lib/live";
import { ago, DEVICE_NAME, uptime } from "../lib/format";
import { PageHead, Skeleton } from "../components/ui";

function signal(rssi: number | null): string {
  if (rssi == null) return "—";
  const quality = rssi > -60 ? "buena" : rssi > -72 ? "media" : "débil";
  return `${rssi} dBm · ${quality}`;
}

export function Devices() {
  const loaded = useLive((s) => s.loaded);
  const devices = Object.values(useLive((s) => s.devices));
  const broker = useLive((s) => s.brokerConnected);

  return (
    <>
      <PageHead title="Dispositivos" meta={broker ? "Backend conectado al broker MQTT" : "Backend sin conexión al broker MQTT"} />
      {!loaded ? <Skeleton lines={4} /> : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Id</th><th>Función</th><th>Estado</th><th>Señal Wi-Fi</th><th>Encendido hace</th><th>IP</th><th>Firmware</th></tr>
            </thead>
            <tbody>
              {devices.map((d) => d && (
                <tr key={d.id}>
                  <td className="mono">{d.id}</td>
                  <td>{DEVICE_NAME[d.id]}</td>
                  <td>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <span className={`dot ${d.online ? "dot--on" : "dot--off"}`} />
                      {d.online ? "En línea" : <span className="muted">Visto {ago(d.last_seen)}</span>}
                    </span>
                  </td>
                  <td className="mono">{signal(d.rssi)}</td>
                  <td className="mono">{d.online ? uptime(d.uptime_ms) : "—"}</td>
                  <td className="mono">{d.ip ?? "—"}</td>
                  <td className="mono">{d.fw ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
