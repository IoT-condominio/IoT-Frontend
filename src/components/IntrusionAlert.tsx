import { useState } from "react";
import { useLive } from "../lib/live";
import { useSession } from "../lib/session";
import { clock } from "../lib/format";
import { AuthImage } from "./ui";
import { SilenceAlarmDialog } from "./PinDialog";

/** Ventana roja que aparece en cualquier pagina cuando sec01 reporta una intrusión. */
export function IntrusionAlert() {
  const alert = useLive((s) => s.alert);
  const dismiss = useLive((s) => s.dismissAlert);
  const silencing = useLive((s) => "silence" in s.pending);
  const isAdmin = useSession((s) => s.user?.role === "admin");
  const [pinOpen, setPinOpen] = useState(false);

  if (!alert || alert.dismissed) return null;

  return (
    <div className="alert" role="alertdialog" aria-modal="true" aria-labelledby="alert-title">
      <div className="alert__box">
        <div className="alert__bar">
          <span>Intrusión</span>
          <span>{clock(alert.at)}</span>
        </div>
        <div className="alert__content">
          <h2 id="alert-title">{alert.heldOpen ? "La puerta principal quedó abierta" : "Se abrió la puerta principal sin tarjeta"}</h2>
          <div className="alert__photo">
            {alert.captureId ? (
              <AuthImage path={`/camera/captures/${alert.captureId}/image`} alt="Foto tomada al detectar la intrusion" />
            ) : (
              <span>Esperando la foto de la cámara…</span>
            )}
          </div>
          {!isAdmin && <p className="muted">Solo un administrador puede desactivar la alarma.</p>}
          <div className="alert__actions">
            <button type="button" className="btn btn--ghost" onClick={dismiss}>Ocultar aviso</button>
            {isAdmin && (
              <button type="button" className="btn btn--danger" data-pending={silencing} disabled={silencing}
                      onClick={() => setPinOpen(true)}>
                {silencing ? "Esperando al dispositivo…" : "Desactivar alarma"}
              </button>
            )}
          </div>
        </div>
      </div>
      <SilenceAlarmDialog open={pinOpen} onClose={() => setPinOpen(false)} />
    </div>
  );
}
