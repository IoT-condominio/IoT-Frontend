import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IdCard } from "lucide-react";
import { api, errorMessage } from "../lib/api";
import { useLive } from "../lib/live";
import { floorName, ROLE_LABEL, useSession } from "../lib/session";
import { stamp } from "../lib/format";
import type { Account as AccountData, Card } from "../lib/types";
import { Dialog, Empty, Note, PageHead, Skeleton } from "../components/ui";

function PasswordForm() {
  const toast = useLive((s) => s.toast);
  const [form, setForm] = useState({ current: "", next: "", again: "" });
  const mismatch = form.again.length > 0 && form.next !== form.again;

  const change = useMutation({
    mutationFn: () => api("/auth/password", { method: "POST", json: { current: form.current, new: form.next } }),
    onSuccess: () => {
      toast("ok", "Contraseña actualizada");
      setForm({ current: "", next: "", again: "" });
    },
    onError: (err) => toast("error", errorMessage(err)),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!mismatch) change.mutate();
  }

  return (
    <form className="stack-form" onSubmit={submit}>
      <label className="field">
        <span className="label">Contraseña actual</span>
        <input type="password" required autoComplete="current-password" value={form.current}
               onChange={(e) => setForm({ ...form, current: e.target.value })} />
      </label>
      <label className="field">
        <span className="label">Nueva contraseña</span>
        <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={form.next}
               onChange={(e) => setForm({ ...form, next: e.target.value })} />
      </label>
      <label className="field">
        <span className="label">Repite la nueva</span>
        <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={form.again}
               aria-invalid={mismatch} onChange={(e) => setForm({ ...form, again: e.target.value })} />
      </label>
      {mismatch && <span className="field-error">Las contraseñas no coinciden.</span>}
      <div>
        <button type="submit" className="btn btn--solid" disabled={change.isPending || mismatch}>
          {change.isPending ? "Guardando…" : "Cambiar contraseña"}
        </button>
      </div>
    </form>
  );
}

export function Account() {
  const user = useSession((s) => s.user);
  const setUser = useSession((s) => s.setUser);
  const toast = useLive((s) => s.toast);
  const qc = useQueryClient();
  const [blocking, setBlocking] = useState<Card | null>(null);

  const account = useQuery({
    queryKey: ["account"],
    queryFn: async () => {
      const data = await api<AccountData>("/auth/account");
      setUser(data.user);
      return data;
    },
  });

  const block = useMutation({
    mutationFn: (uid: string) => api<AccountData>(`/auth/cards/${encodeURIComponent(uid)}/block`, { method: "POST" }),
    onSuccess: (data) => {
      qc.setQueryData(["account"], data);
      toast("ok", "Tarjeta bloqueada: ya no abre la puerta");
      setBlocking(null);
    },
    onError: (err) => toast("error", errorMessage(err)),
  });

  const cards = account.data?.cards ?? [];

  return (
    <>
      <PageHead title="Mi cuenta" meta={user ? `${user.username} · ${ROLE_LABEL[user.role]}${user.floor ? ` · ${floorName(user.floor)}` : ""}` : undefined} />

      <div className="grid-2">
        <section className="section">
          <div className="section__head"><h2>Mis tarjetas</h2></div>
          {account.isLoading ? <Skeleton lines={3} /> : account.error ? (
            <Note tone="error">{errorMessage(account.error)}</Note>
          ) : cards.length === 0 ? (
            <Empty title="No tienes tarjetas asignadas.">Pide a administración que te asigne una.</Empty>
          ) : (
            <ul className="cards">
              {cards.map((c) => (
                <li key={c.uid} className={`card-chip${c.active ? "" : " card-chip--off"}`}>
                  <IdCard aria-hidden="true" />
                  <div>
                    <strong>{c.name}</strong>
                    <div className="mono muted">{c.uid}</div>
                    <div className="muted" style={{ fontSize: 12.5 }}>Desde {stamp(c.created_at)}</div>
                  </div>
                  {c.active ? (
                    <button type="button" className="btn btn--sm btn--danger" onClick={() => setBlocking(c)}>
                      La perdí: bloquear
                    </button>
                  ) : (
                    <span className="tag tag--red">Bloqueada</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {cards.some((c) => !c.active) && (
            <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
              Si la encuentras, administración puede reactivarla.
            </p>
          )}
        </section>

        <section className="section">
          <div className="section__head"><h2>Contraseña</h2></div>
          <PasswordForm />
        </section>
      </div>

      <Dialog open={blocking !== null} onClose={() => setBlocking(null)} labelledBy="block-title">
        {blocking && (
          <div className="dialog__body">
            <h2 id="block-title">¿Bloquear la tarjeta {blocking.name}?</h2>
            <p>Dejará de abrir la puerta principal en cuanto el ESP32 reciba la lista. Solo administración puede reactivarla.</p>
            <div className="dialog__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setBlocking(null)}>Cancelar</button>
              <button type="button" className="btn btn--danger" disabled={block.isPending}
                      onClick={() => block.mutate(blocking.uid)}>
                {block.isPending ? "Bloqueando…" : "Bloquear"}
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
