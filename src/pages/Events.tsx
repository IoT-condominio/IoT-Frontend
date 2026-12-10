import { useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { api, API_URL, errorMessage } from "../lib/api";
import { useLive } from "../lib/live";
import { canOperate, floorName, useSession } from "../lib/session";
import { describeEvent, stamp } from "../lib/format";
import type { BuildingEvent, User } from "../lib/types";
import { Empty, Note, PageHead, Skeleton } from "../components/ui";

const TYPES: { value: string; label: string }[] = [
  { value: "", label: "Todo" },
  { value: "access", label: "Entradas y tarjetas" },
  { value: "command", label: "Acciones de usuarios" },
  { value: "intrusion,alarm", label: "Alarmas e intrusiones" },
  { value: "door", label: "Puerta" },
  { value: "garage", label: "Cochera" },
  { value: "boot", label: "Reinicios" },
];

export function EventMark({ event }: { event: BuildingEvent }) {
  const kind = event.type === "access" && !event.data.granted ? "denied" : event.type;
  return <span className={`log__mark log__mark--${kind}`} aria-hidden="true" />;
}

interface Filters {
  type: string;
  floor: string;
  user: string;
  from: string; // AAAA-MM-DD (dia local)
  to: string;
}

const EMPTY: Filters = { type: "", floor: "", user: "", from: "", to: "" };

/** Convierte los filtros a la query del backend; las fechas son dias locales completos. */
function toQuery(f: Filters): URLSearchParams {
  const q = new URLSearchParams();
  if (f.type) q.set("type", f.type);
  if (f.floor) q.set("floor", f.floor);
  if (f.user) q.set("user_id", f.user);
  if (f.from) q.set("since", new Date(`${f.from}T00:00:00`).toISOString());
  if (f.to) {
    const end = new Date(`${f.to}T00:00:00`);
    end.setDate(end.getDate() + 1);
    q.set("until", end.toISOString());
  }
  return q;
}

export function Events() {
  const user = useSession((s) => s.user);
  const token = useSession((s) => s.token);
  const toast = useLive((s) => s.toast);
  const isAdmin = user?.role === "admin";
  const [f, setF] = useState<Filters>(EMPTY);
  const [exporting, setExporting] = useState(false);
  const params = toQuery(f).toString();

  const users = useQuery({ queryKey: ["users"], queryFn: () => api<User[]>("/users"), enabled: isAdmin });
  const names = new Map((users.data ?? []).map((u) => [u.id, u.username]));

  const query = useInfiniteQuery({
    queryKey: ["events", "list", params],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      api<BuildingEvent[]>(`/events?limit=50${params ? `&${params}` : ""}${pageParam ? `&before_id=${pageParam}` : ""}`),
    getNextPageParam: (last) => (last.length === 50 ? last[last.length - 1].id : undefined),
  });
  const events = query.data?.pages.flat() ?? [];

  async function exportCsv() {
    setExporting(true);
    try {
      const res = await fetch(`${API_URL}/api/v1/events/export.csv${params ? `?${params}` : ""}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error(`El servidor respondió ${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `registro-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toast("error", `No se pudo exportar: ${errorMessage(err)}`);
    } finally {
      setExporting(false);
    }
  }

  const set = (k: keyof Filters) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const active = params.length > 0;

  return (
    <>
      <PageHead title="Registro"
                meta={canOperate(user) ? "Todo lo que pasa en el edificio y quién lo hizo"
                  : `Accesos, alarmas y lo que pasa en ${floorName(user?.floor).toLowerCase()}`}>
        <button type="button" className="btn" disabled={exporting} onClick={exportCsv}>
          <Download aria-hidden="true" /> {exporting ? "Exportando…" : "Exportar CSV"}
        </button>
      </PageHead>

      <div className="form-row filters">
        <label className="field">
          <span className="label">Tipo</span>
          <select value={f.type} onChange={set("type")}>
            {TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>
        {canOperate(user) && (
          <label className="field">
            <span className="label">Piso</span>
            <select value={f.floor} onChange={set("floor")}>
              <option value="">Todos</option>
              {[2, 3, 4].map((n) => <option key={n} value={n}>{floorName(n)}</option>)}
            </select>
          </label>
        )}
        {isAdmin && (
          <label className="field">
            <span className="label">Usuario</span>
            <select value={f.user} onChange={set("user")}>
              <option value="">Todos</option>
              {(users.data ?? []).map((u) => <option key={u.id} value={u.id}>{u.username}</option>)}
            </select>
          </label>
        )}
        <label className="field">
          <span className="label">Desde</span>
          <input type="date" value={f.from} max={f.to || undefined} onChange={set("from")} />
        </label>
        <label className="field">
          <span className="label">Hasta</span>
          <input type="date" value={f.to} min={f.from || undefined} onChange={set("to")} />
        </label>
        <button type="button" className="btn btn--ghost" disabled={!active} onClick={() => setF(EMPTY)}>Limpiar</button>
      </div>

      {query.isLoading ? <Skeleton lines={8} /> : query.error ? (
        <Note tone="error" action={<button className="btn btn--sm" onClick={() => query.refetch()}>Reintentar</button>}>
          {errorMessage(query.error)}
        </Note>
      ) : events.length === 0 ? (
        <Empty title={active ? "No hay eventos con estos filtros." : "Todavía no hay actividad registrada."} />
      ) : (
        <>
          <ul className="log log--wide">
            {events.map((e) => (
              <li key={e.id}>
                <time dateTime={e.received_at}>{stamp(e.received_at)}</time>
                <EventMark event={e} />
                <span>
                  {describeEvent(e.type, e.data)}
                  {e.floor != null && <span className="log__dev">{floorName(e.floor)}</span>}
                  {isAdmin && e.user_id != null && e.type !== "command" && names.get(e.user_id) && (
                    <span className="log__dev">@{names.get(e.user_id)}</span>
                  )}
                  <span className="log__dev">{e.device_id}</span>
                </span>
              </li>
            ))}
          </ul>
          {query.hasNextPage && (
            <button type="button" className="btn btn--ghost" style={{ marginTop: 16 }}
                    disabled={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
              {query.isFetchingNextPage ? "Cargando…" : "Cargar más"}
            </button>
          )}
        </>
      )}
    </>
  );
}
