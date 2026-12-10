import { useState, type FormEvent } from "react";
import { api } from "../lib/api";
import { sendCommand } from "../lib/live";
import { Dialog } from "./ui";

/** Desactivar la alarma: solo admin, con PIN. El ESP32 tiene la ultima palabra. */
export function SilenceAlarmDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const ok = await sendCommand(["silence"], () => api("/security/alarm/silence", { method: "POST", json: { pin } }));
    setBusy(false);
    setPin("");
    if (ok) onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} labelledBy="pin-title">
      <form className="dialog__body" onSubmit={submit}>
        <h2 id="pin-title">Desactivar alarma</h2>
        <p className="muted">
          El buzzer se apaga y el incidente se cierra, pero el sistema sigue vigilando: si la puerta se vuelve a
          abrir sin tarjeta, la alarma suena otra vez.
        </p>
        <label className="field">
          <span className="label">Tu PIN</span>
          <input
            className="pin-input"
            inputMode="numeric"
            autoComplete="off"
            pattern="\d{4,8}"
            maxLength={8}
            required
            autoFocus
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
          />
        </label>
        <div className="dialog__actions">
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn--danger" disabled={busy || pin.length < 4}>
            {busy ? "Enviando…" : "Desactivar"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
