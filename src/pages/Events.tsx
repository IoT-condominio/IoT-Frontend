import { useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { api, errorMessage } from "../lib/api";
import { describeEvent, stamp } from "../lib/format";
import type { BuildingEvent } from "../lib/types";
import { Empty, Note, PageHead, Skeleton } from "../components/ui";

const FILTERS: { value: string; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "access", label: "Accesos" },
  { value: "intrusion", label: "Intrusiones" },
  { value: "alarm", label: "Alarma" },
  { value: "door", label: "Puerta" },
  { value: "garage", label: "Cochera" },
  { value: "boot", label: "Reinicios" },
];

export function EventMark({ event }: { event: BuildingEvent }) {
  const kind = event.type === "access" && !event.data.granted ? "denied" : event.type;
  return <span className={`log__mark log__mark--${kind}`} aria-hidden="true" />;
}

export function Events() {
  const [type, setType] = useState("");
  const query = useInfiniteQuery({
    queryKey: ["events", "list", type],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      api<BuildingEvent[]>(`/events?limit=50${type ? `&type=${type}` : ""}${pageParam ? `&before_id=${pageParam}` : ""}`),
    getNextPageParam: (last) => (last.length === 50 ? last[last.length - 1].id : undefined),
  });
  const events = query.data?.pages.flat() ?? [];

  return (
    <>
      <PageHead title="Eventos" meta="Bitácora de todo lo que reportan los dispositivos">
        <label className="field" style={{ minWidth: 170 }}>
          <span className="sr-only">Filtrar por tipo</span>
          <select value={type} onChange={(e) => setType(e.target.value)}>
            {FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </label>
      </PageHead>

      {query.isLoading ? <Skeleton lines={8} /> : query.error ? (
        <Note tone="error" action={<button className="btn btn--sm" onClick={() => query.refetch()}>Reintentar</button>}>
          {errorMessage(query.error)}
        </Note>
      ) : events.length === 0 ? (
        <Empty title="No hay eventos con este filtro." />
      ) : (
        <>
          <ul className="log">
            {events.map((e) => (
              <li key={e.id}>
                <time dateTime={e.received_at}>{stamp(e.received_at)}</time>
                <EventMark event={e} />
                <span>{describeEvent(e.type, e.data)}<span className="log__dev">{e.device_id}</span></span>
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
