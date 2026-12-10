import { useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { DoorOpen, Globe, IdCard } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { canOperate, floorName, useSession } from "../lib/session";
import { stamp } from "../lib/format";
import type { Entry, EntryStats } from "../lib/types";
import { AuthImage, Dialog, Empty, Note, PageHead, Skeleton } from "../components/ui";

// Un color por piso (el 1 = recepcion / sin dueño). Se usan igual en el grafico y en las fichas.
const FLOOR_KEYS: (number | null)[] = [null, 2, 3, 4];
const FLOOR_CLASS = (floor: number | null) => `fl-${floor ?? "x"}`;
const FLOOR_LABEL = (floor: number | null) => (floor == null ? "Recepción / sin asignar" : floorName(floor));

/** Fichas de entrada con su foto. Las usan esta pagina y el panel del residente. */
export function EntryGrid({ entries }: { entries: Entry[] }) {
  const [open, setOpen] = useState<Entry | null>(null);
  return (
    <>
      <div className="shots">
        {entries.map((e) => (
          <figure className="shot entry" key={e.event_id}>
            {e.capture_id ? (
              <button type="button" className="shot__img" onClick={() => setOpen(e)}
                      aria-label={`Ver foto de la entrada de ${e.name ?? "alguien"}`}>
                <AuthImage path={`/camera/captures/${e.capture_id}/image`} alt={`Entrada de ${e.name ?? "alguien"}`} />
              </button>
            ) : (
              <div className="shot__img entry__nophoto"><DoorOpen aria-hidden="true" /><span>Sin foto</span></div>
            )}
            <figcaption>
              <span className="entry__who">
                <i className={`swatch ${FLOOR_CLASS(e.floor)}`} aria-hidden="true" />
                {e.name ?? "—"}
              </span>
              <time className="mono muted" dateTime={e.at}>{stamp(e.at)}</time>
            </figcaption>
            <div className="entry__meta muted">
              {e.via === "web" ? <Globe aria-hidden="true" /> : <IdCard aria-hidden="true" />}
              {e.via === "web" ? "Abierta desde la web" : "Tarjeta"} · {FLOOR_LABEL(e.floor)}
            </div>
          </figure>
        ))}
      </div>
      <Dialog open={open !== null} onClose={() => setOpen(null)} className="lightbox" labelledBy="entry-photo-title">
        {open?.capture_id && (
          <div className="dialog__body">
            <h2 id="entry-photo-title">{open.name ?? "Entrada"} · {stamp(open.at)}</h2>
            <AuthImage path={`/camera/captures/${open.capture_id}/image`} alt={`Entrada de ${open.name ?? "alguien"}`} />
            <div className="dialog__actions">
              <button type="button" className="btn" onClick={() => setOpen(null)}>Cerrar</button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}

// ---------- Graficos (SVG propio: barras apiladas por piso) ----------
function lastDays(days: number): string[] {
  const out: string[] = [];
  const today = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`);
  }
  return out;
}

const dayLabel = (key: string) => {
  const [, m, d] = key.split("-");
  return `${Number(d)}/${Number(m)}`;
};

function StackedBars({ keys, rows, labelOf, title, floors }: {
  keys: string[];
  rows: EntryStats["by_day"];
  labelOf: (key: string) => string;
  title: string;
  floors: (number | null)[];
}) {
  const W = 900, H = 200, left = 32, bottom = 26, top = 10;
  const count = (key: string, floor: number | null) =>
    rows.find((r) => r.key === key && r.floor === floor)?.count ?? 0;
  const totals = keys.map((k) => floors.reduce<number>((sum, f) => sum + count(k, f), 0));
  const max = Math.max(1, ...totals);
  const step = Math.max(1, Math.ceil(max / 4));
  const ticks = Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step);
  const plotH = H - top - bottom;
  const slot = (W - left) / keys.length;
  const barW = Math.min(36, slot * 0.62);
  const y = (v: number) => top + plotH - (v / (ticks.at(-1) || 1)) * plotH;
  const labelEvery = Math.ceil(keys.length / 24);

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={W} y1={y(t)} y2={y(t)} className="chart__grid" />
          <text x={left - 6} y={y(t) + 4} textAnchor="end" className="chart__tick">{t}</text>
        </g>
      ))}
      {keys.map((k, i) => {
        let acc = 0;
        const x = left + i * slot + (slot - barW) / 2;
        return (
          <g key={k}>
            <title>{`${labelOf(k)}: ${totals[i]} entrada${totals[i] === 1 ? "" : "s"}`}</title>
            {floors.map((f) => {
              const v = count(k, f);
              if (!v) return null;
              const y1 = y(acc + v), y0 = y(acc);
              acc += v;
              return <rect key={String(f)} x={x} y={y1} width={barW} height={Math.max(0, y0 - y1)} className={FLOOR_CLASS(f)} />;
            })}
            {i % labelEvery === 0 && (
              <text x={x + barW / 2} y={H - 8} textAnchor="middle" className="chart__tick">{labelOf(k)}</text>
            )}
          </g>
        );
      })}
      <line x1={left} x2={W} y1={y(0)} y2={y(0)} className="chart__axis" />
    </svg>
  );
}

function EntryCharts({ days }: { days: number }) {
  const user = useSession((s) => s.user);
  const stats = useQuery({
    queryKey: ["entries", "stats", days],
    queryFn: () => api<EntryStats>(`/security/entries/stats?days=${days}`),
  });
  if (stats.isLoading) return <Skeleton lines={5} />;
  if (stats.error) return <Note tone="error">{errorMessage(stats.error)}</Note>;
  const data = stats.data!;
  const total = data.by_day.reduce((s, r) => s + r.count, 0);
  if (total === 0) return <Empty title="Sin entradas en este periodo.">Cuando alguien pase una tarjeta válida aparecerá aquí.</Empty>;

  const floors = canOperate(user) ? FLOOR_KEYS : [user?.floor ?? null];
  const hours = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, "0"));
  const perHour = hours.map((h) => data.by_hour.filter((r) => r.key === h).reduce((s, r) => s + r.count, 0));
  const peak = hours[perHour.indexOf(Math.max(...perHour))];

  return (
    <>
      <div className="readouts" style={{ marginBottom: 20 }}>
        <div className="readout">
          <div className="label">Entradas</div>
          <div className="readout__value mono">{total}</div>
          <div className="readout__sub">últimos {days} días</div>
        </div>
        <div className="readout">
          <div className="label">Hora pico</div>
          <div className="readout__value mono">{peak}:00</div>
          <div className="readout__sub">{Math.max(...perHour)} entradas en esa hora</div>
        </div>
        {canOperate(user) && [2, 3, 4].map((f) => (
          <div className="readout" key={f}>
            <div className="label"><i className={`swatch ${FLOOR_CLASS(f)}`} aria-hidden="true" /> {floorName(f)}</div>
            <div className="readout__value mono">{data.by_day.filter((r) => r.floor === f).reduce((s, r) => s + r.count, 0)}</div>
          </div>
        ))}
      </div>
      <div className="charts">
        <figure className="chart-box">
          <figcaption className="label">Entradas por día</figcaption>
          <StackedBars keys={lastDays(days)} rows={data.by_day} labelOf={dayLabel} floors={floors}
                       title={`Entradas por día, últimos ${days} días`} />
        </figure>
        <figure className="chart-box">
          <figcaption className="label">Entradas por hora del día</figcaption>
          <StackedBars keys={hours} rows={data.by_hour} labelOf={(h) => `${Number(h)}h`} floors={floors}
                       title="Entradas por hora del día" />
        </figure>
      </div>
      {canOperate(user) && (
        <div className="legend">
          {FLOOR_KEYS.map((f) => <span key={String(f)}><i className={`swatch ${FLOOR_CLASS(f)}`} />{FLOOR_LABEL(f)}</span>)}
        </div>
      )}
    </>
  );
}

export function Entries() {
  const user = useSession((s) => s.user);
  const [days, setDays] = useState(7);
  const list = useInfiniteQuery({
    queryKey: ["entries", "list"],
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      api<Entry[]>(`/security/entries?limit=24${pageParam ? `&before_id=${pageParam}` : ""}`),
    getNextPageParam: (last) => (last.length === 24 ? last[last.length - 1].event_id : undefined),
  });
  const entries = list.data?.pages.flat() ?? [];

  return (
    <>
      <PageHead title="Entradas"
                meta={canOperate(user) ? "Cada ingreso al edificio, con su foto" : `Ingresos de ${floorName(user?.floor)}, con su foto`}>
        <div className="segmented" role="group" aria-label="Periodo">
          {[7, 30].map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{d} días</button>
          ))}
        </div>
      </PageHead>

      <section className="section">
        <div className="section__head"><h2>Resumen</h2></div>
        <EntryCharts days={days} />
      </section>

      <section className="section">
        <div className="section__head"><h2>Galería</h2></div>
        {list.isLoading ? <Skeleton lines={4} /> : list.error ? (
          <Note tone="error" action={<button className="btn btn--sm" onClick={() => list.refetch()}>Reintentar</button>}>
            {errorMessage(list.error)}
          </Note>
        ) : entries.length === 0 ? (
          <Empty title="Todavía no hay entradas registradas." />
        ) : (
          <>
            <EntryGrid entries={entries} />
            {list.hasNextPage && (
              <button type="button" className="btn btn--ghost" style={{ marginTop: 16 }}
                      disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>
                {list.isFetchingNextPage ? "Cargando…" : "Cargar más"}
              </button>
            )}
          </>
        )}
      </section>
    </>
  );
}
