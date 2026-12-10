import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Aperture, Play, Square } from "lucide-react";
import { api, API_URL, errorMessage, getTicket } from "../lib/api";
import { sendCommand, useLive } from "../lib/live";
import { canOperate, useSession } from "../lib/session";
import { stamp } from "../lib/format";
import type { CameraStatus, Capture } from "../lib/types";
import { AuthImage, Dialog, Empty, Note, PageHead, Skeleton } from "../components/ui";

function Live({ online }: { online: boolean }) {
  const [src, setSrc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    if (!src) return;
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [src]);

  async function start() {
    setError(null);
    try {
      const ticket = await getTicket();
      setSrc(`${API_URL}/api/v1/camera/stream?ticket=${encodeURIComponent(ticket)}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div>
      <div className="monitor">
        {src ? (
          <>
            <img src={src} alt="Video en vivo de la cámara" onError={() => { setSrc(null); setError("Se cortó el video."); }} />
            <div className="monitor__hud">
              <span><span className="rec">●</span> CAM01 · EN VIVO</span>
              <span>{now.toLocaleTimeString("es")}</span>
            </div>
          </>
        ) : (
          <div className="monitor__idle">
            <span>{online ? "La cámara envia video solo mientras alguien mira." : "La cámara está sin conexión."}</span>
            <button type="button" className="btn btn--ghost" style={{ color: "#f4f1ea", borderColor: "#85806f" }}
                    disabled={!online} onClick={start}>
              <Play aria-hidden="true" /> Ver en vivo
            </button>
          </div>
        )}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center" }}>
        {src && <button type="button" className="btn btn--sm" onClick={() => setSrc(null)}><Square size={14} /> Detener</button>}
        {error && <span className="muted">{error}</span>}
      </div>
    </div>
  );
}

export function Camera() {
  const user = useSession((s) => s.user);
  const capturing = useLive((s) => "capture" in s.pending);
  const [open, setOpen] = useState<Capture | null>(null);

  const status = useQuery({ queryKey: ["camera-status"], queryFn: () => api<CameraStatus>("/camera/status"), refetchInterval: 10_000 });
  const captures = useQuery({ queryKey: ["captures"], queryFn: () => api<Capture[]>("/camera/captures?limit=48") });
  const online = Boolean(status.data?.online);

  return (
    <>
      <PageHead title="Cámara" meta={status.data ? (online ? "cam01 en línea" : "cam01 sin conexión") : undefined}>
        {canOperate(user) && (
          <button type="button" className="btn" disabled={!online || capturing}
                  onClick={() => void sendCommand(["capture"], () => api("/camera/captures", { method: "POST" }))}>
            <Aperture aria-hidden="true" /> {capturing ? "Tomando foto…" : "Tomar foto"}
          </button>
        )}
      </PageHead>

      <section className="section"><Live online={online} /></section>

      <section className="section">
        <div className="section__head"><h2>Capturas</h2><span className="label">Entradas, intrusiones y manuales</span></div>
        {captures.isLoading ? <Skeleton /> : captures.error ? (
          <Note tone="error">{errorMessage(captures.error)}</Note>
        ) : !captures.data?.length ? (
          <Empty title="Aún no hay capturas.">Se guardan automáticamente con cada intrusión.</Empty>
        ) : (
          <div className="shots">
            {captures.data.map((c) => (
              <figure className="shot" key={c.id}>
                <button type="button" className="shot__img" onClick={() => setOpen(c)} aria-label={`Ampliar captura ${c.id}`}>
                  <AuthImage path={`/camera/captures/${c.id}/image`} alt={`Captura ${c.id}`} />
                </button>
                <figcaption>
                  <span className="mono">{stamp(c.created_at)}</span>
                  {c.reason === "intrusion" ? <span className="tag tag--red">Intrusión</span>
                    : c.reason === "entry" ? <span className="tag tag--green">Entrada</span> : <span className="tag">Manual</span>}
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>

      <Dialog open={open !== null} onClose={() => setOpen(null)} className="lightbox" labelledBy="shot-title">
        {open && (
          <div>
            <AuthImage path={`/camera/captures/${open.id}/image`} alt={`Captura ${open.id}`} />
            <div className="dialog__body" style={{ gridTemplateColumns: "1fr auto", alignItems: "center" }}>
              <span id="shot-title" className="mono">{stamp(open.created_at)} · {open.reason === "intrusion" ? "Intrusión" : open.reason === "entry" ? "Entrada" : "Manual"}</span>
              <button type="button" className="btn btn--sm" onClick={() => setOpen(null)}>Cerrar</button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
