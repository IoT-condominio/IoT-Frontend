import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useLive } from "../lib/live";
import { useSession } from "../lib/session";
import { ago, stamp } from "../lib/format";
import type { BuildingEvent, Card } from "../lib/types";
import { Empty, Note, PageHead, Skeleton } from "../components/ui";
import { SilenceAlarmDialog } from "../components/PinDialog";

function AccessLog() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["events", "access"],
    queryFn: () => api<BuildingEvent[]>("/security/access-logs?limit=40"),
  });
  if (isLoading) return <Skeleton lines={5} />;
  if (error) return <Note tone="error" action={<button className="btn btn--sm" onClick={() => refetch()}>Reintentar</button>}>{errorMessage(error)}</Note>;
  if (!data?.length) return <Empty title="Nadie pasó una tarjeta todavía." />;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>Hora</th><th>Tarjeta</th><th>Nombre</th><th>Resultado</th></tr></thead>
        <tbody>
          {data.map((e) => (
            <tr key={e.id}>
              <td className="mono">{stamp(e.received_at)}</td>
              <td className="mono">{String(e.data.uid ?? "—")}</td>
              <td>{e.data.granted ? String(e.data.name ?? "—") : <span className="muted">No registrada</span>}</td>
              <td>{e.data.granted ? <span className="tag tag--green">Permitido</span> : <span className="tag tag--amber">Denegado</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cards() {
  const qc = useQueryClient();
  const toast = useLive((s) => s.toast);
  const [uid, setUid] = useState("");
  const [name, setName] = useState("");
  const { data, isLoading, error } = useQuery({ queryKey: ["cards"], queryFn: () => api<Card[]>("/security/cards") });

  const onChange = (res: { cards: Card[]; synced: boolean }) => {
    qc.setQueryData(["cards"], res.cards);
    if (res.synced) toast("ok", "Lista enviada al ESP32 de seguridad");
    else toast("error", "Guardado, pero el broker no está disponible: sincroniza cuando vuelva");
  };
  const add = useMutation({
    mutationFn: () => api<{ cards: Card[]; synced: boolean }>("/security/cards", { method: "POST", json: { uid, name } }),
    onSuccess: (res) => { onChange(res); setUid(""); setName(""); },
    onError: (err) => toast("error", errorMessage(err)),
  });
  const remove = useMutation({
    mutationFn: (cardUid: string) => api<{ cards: Card[]; synced: boolean }>(`/security/cards/${cardUid}`, { method: "DELETE" }),
    onSuccess: onChange,
    onError: (err) => toast("error", errorMessage(err)),
  });
  const sync = useMutation({
    mutationFn: () => api<{ cards: Card[]; synced: boolean }>("/security/cards/sync", { method: "POST" }),
    onSuccess: onChange,
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    add.mutate();
  }

  return (
    <>
      <form className="form-row" onSubmit={submit} style={{ marginBottom: 16 }}>
        <label className="field">
          <span className="label">UID de la tarjeta</span>
          <input className="mono" placeholder="A1 B2 C3 D4" required value={uid} onChange={(e) => setUid(e.target.value)} />
        </label>
        <label className="field">
          <span className="label">Nombre</span>
          <input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="submit" className="btn btn--solid" disabled={add.isPending}>Registrar</button>
        <button type="button" className="btn btn--ghost" disabled={sync.isPending} onClick={() => sync.mutate()}>Sincronizar</button>
      </form>
      <p className="muted" style={{ fontSize: 13, marginBottom: 12 }}>
        Pasa la tarjeta por el lector: si no está registrada, su UID aparece en el registro de accesos.
      </p>
      {isLoading ? <Skeleton /> : error ? <Note tone="error">{errorMessage(error)}</Note> : !data?.length ? (
        <Empty title="No hay tarjetas registradas.">Sin tarjetas, cualquier apertura de la puerta dispara la alarma.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Nombre</th><th>UID</th><th>Alta</th><th /></tr></thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.uid}>
                  <td>{c.name}</td>
                  <td className="mono">{c.uid}</td>
                  <td className="muted">{stamp(c.created_at)}</td>
                  <td className="num">
                    <button type="button" className="btn btn--sm btn--ghost" aria-label={`Eliminar tarjeta de ${c.name}`}
                            disabled={remove.isPending} onClick={() => remove.mutate(c.uid)}>
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export function Security() {
  const isAdmin = useSession((s) => s.user?.role === "admin");
  const security = useLive((s) => s.security);
  const device = useLive((s) => s.devices.sec01);
  const silencing = useLive((s) => "silence" in s.pending);
  const [pinOpen, setPinOpen] = useState(false);
  const sec = security?.data;

  return (
    <>
      <PageHead title="Seguridad" meta={device?.online ? "sec01 en línea" : `sec01 sin conexión · visto ${ago(device?.last_seen ?? null)}`}>
        {isAdmin && sec?.alarm && (
          <button type="button" className="btn btn--danger" disabled={silencing} onClick={() => setPinOpen(true)}>
            {silencing ? "Esperando al dispositivo…" : "Desactivar alarma"}
          </button>
        )}
      </PageHead>

      {device && !device.online && (
        <Note tone="warn">
          Sin conexión con sec01. La alarma sigue funcionando en el propio ESP32; aquí ves el último estado que reportó.
        </Note>
      )}

      <div className="readouts" style={{ marginBottom: 28 }}>
        <div className={`readout${sec?.alarm ? " readout--alarm" : ""}`}>
          <div className="label">Alarma</div>
          <div className="readout__value">{sec ? (sec.alarm ? "Sonando" : "Vigilando") : "—"}</div>
          <div className="readout__sub">{sec?.alarm ? "Puerta abierta sin tarjeta válida" : "Sin incidentes abiertos"}</div>
        </div>
        <div className={`readout${sec?.door === "open" ? " readout--warn" : ""}`}>
          <div className="label">Puerta</div>
          <div className="readout__value">{sec ? (sec.door === "open" ? "Abierta" : "Cerrada") : "—"}</div>
          <div className="readout__sub">{sec?.window ? "Ventana de 10 s tras tarjeta válida" : " "}</div>
        </div>
        <div className="readout">
          <div className="label">Tarjetas en el ESP32</div>
          <div className="readout__value mono">{sec?.cards ?? "—"}</div>
          <div className="readout__sub">Copia local para funcionar sin red</div>
        </div>
      </div>

      <section className="section">
        <div className="section__head"><h2>Registro de accesos</h2></div>
        <AccessLog />
      </section>

      {isAdmin && (
        <section className="section">
          <div className="section__head"><h2>Tarjetas autorizadas</h2></div>
          <Cards />
        </section>
      )}

      <SilenceAlarmDialog open={pinOpen} onClose={() => setPinOpen(false)} />
    </>
  );
}
