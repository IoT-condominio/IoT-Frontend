import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useLive } from "../lib/live";
import { floorName, useSession } from "../lib/session";
import { ago, stamp } from "../lib/format";
import type { BuildingEvent, Card, CardsChange, User } from "../lib/types";
import { Empty, Note, PageHead, Skeleton } from "../components/ui";
import { SilenceAlarmDialog } from "../components/PinDialog";

function AccessLog() {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["events", "access"],
    queryFn: () => api<BuildingEvent[]>("/security/access-logs?limit=15"),
  });
  if (isLoading) return <Skeleton lines={5} />;
  if (error) return <Note tone="error" action={<button className="btn btn--sm" onClick={() => refetch()}>Reintentar</button>}>{errorMessage(error)}</Note>;
  if (!data?.length) return <Empty title="Nadie pasó una tarjeta todavía." />;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>Hora</th><th>Tarjeta</th><th>Nombre</th><th>Piso</th><th>Resultado</th></tr></thead>
        <tbody>
          {data.map((e) => (
            <tr key={e.id}>
              <td className="mono">{stamp(e.received_at)}</td>
              <td className="mono">{e.data.via === "web" ? "web" : String(e.data.uid ?? "—")}</td>
              <td>{e.data.granted ? String(e.data.name ?? "—") : <span className="muted">No registrada</span>}</td>
              <td className="muted">{e.floor != null ? floorName(e.floor) : "—"}</td>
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
  const [owner, setOwner] = useState("");
  const { data, isLoading, error } = useQuery({ queryKey: ["cards"], queryFn: () => api<Card[]>("/security/cards") });
  const users = useQuery({ queryKey: ["users"], queryFn: () => api<User[]>("/users") });
  const byId = new Map((users.data ?? []).map((u) => [u.id, u]));
  const ownerLabel = (u: User) => `${u.username}${u.floor ? ` · ${floorName(u.floor)}` : ""}`;

  const onChange = (res: CardsChange) => {
    qc.setQueryData(["cards"], res.cards);
    if (res.synced) toast("ok", "Lista enviada al ESP32 de seguridad");
    else toast("error", "Guardado, pero el broker no está disponible: sincroniza cuando vuelva");
  };
  const add = useMutation({
    mutationFn: () => api<CardsChange>("/security/cards", {
      method: "POST", json: { uid, name, user_id: owner ? Number(owner) : null },
    }),
    onSuccess: (res) => { onChange(res); setUid(""); setName(""); setOwner(""); },
    onError: (err) => toast("error", errorMessage(err)),
  });
  const patch = useMutation({
    mutationFn: ({ cardUid, body }: { cardUid: string; body: Partial<Pick<Card, "user_id" | "active">> }) =>
      api<CardsChange>(`/security/cards/${cardUid}`, { method: "PATCH", json: body }),
    onSuccess: onChange,
    onError: (err) => toast("error", errorMessage(err)),
  });
  const remove = useMutation({
    mutationFn: (cardUid: string) => api<CardsChange>(`/security/cards/${cardUid}`, { method: "DELETE" }),
    onSuccess: onChange,
    onError: (err) => toast("error", errorMessage(err)),
  });
  const sync = useMutation({
    mutationFn: () => api<CardsChange>("/security/cards/sync", { method: "POST" }),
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
        <label className="field">
          <span className="label">Dueño</span>
          <select value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">Sin asignar</option>
            {(users.data ?? []).map((u) => <option key={u.id} value={u.id}>{ownerLabel(u)}</option>)}
          </select>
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
            <thead><tr><th>Nombre</th><th>UID</th><th>Dueño</th><th>Estado</th><th>Alta</th><th /></tr></thead>
            <tbody>
              {data.map((c) => (
                <tr key={c.uid}>
                  <td>{c.name}</td>
                  <td className="mono">{c.uid}</td>
                  <td>
                    <label className="field">
                      <span className="sr-only">Dueño de la tarjeta {c.name}</span>
                      <select value={c.user_id ?? ""} disabled={patch.isPending}
                              onChange={(e) => patch.mutate({ cardUid: c.uid, body: { user_id: e.target.value ? Number(e.target.value) : null } })}>
                        <option value="">Sin asignar</option>
                        {(users.data ?? []).map((u) => <option key={u.id} value={u.id}>{ownerLabel(u)}</option>)}
                        {c.user_id != null && !byId.has(c.user_id) && <option value={c.user_id}>Usuario #{c.user_id}</option>}
                      </select>
                    </label>
                  </td>
                  <td>
                    {c.active ? <span className="tag tag--green">Activa</span> : (
                      <button type="button" className="btn btn--sm btn--ghost" disabled={patch.isPending}
                              onClick={() => patch.mutate({ cardUid: c.uid, body: { active: true } })}>
                        Bloqueada · reactivar
                      </button>
                    )}
                  </td>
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

      {isAdmin && (
        <section className="section">
          <div className="section__head"><h2>Tarjetas autorizadas</h2></div>
          <Cards />
        </section>
      )}

      <section className="section">
        <div className="section__head"><h2>Últimos accesos</h2><Link to="/registro" className="label">Registro completo →</Link></div>
        <AccessLog />
      </section>

      <SilenceAlarmDialog open={pinOpen} onClose={() => setPinOpen(false)} />
    </>
  );
}
