import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, errorMessage } from "../lib/api";
import { useLive } from "../lib/live";
import { floorName, ROLE_LABEL, useSession } from "../lib/session";
import { stamp } from "../lib/format";
import { RESIDENT_FLOORS, type Card, type Role, type User } from "../lib/types";
import { Empty, Note, PageHead, Skeleton } from "../components/ui";

export function Users() {
  const me = useSession((s) => s.user);
  const toast = useLive((s) => s.toast);
  const qc = useQueryClient();
  const [form, setForm] = useState({ username: "", password: "", role: "resident" as Role, floor: 2, pin: "" });

  const users = useQuery({ queryKey: ["users"], queryFn: () => api<User[]>("/users") });
  const cards = useQuery({ queryKey: ["cards"], queryFn: () => api<Card[]>("/security/cards") });
  const cardsOf = (id: number) => (cards.data ?? []).filter((c) => c.user_id === id);
  const refresh = () => qc.invalidateQueries({ queryKey: ["users"] });

  const create = useMutation({
    mutationFn: () => api<User>("/users", {
      method: "POST",
      json: {
        username: form.username.trim(),
        password: form.password,
        role: form.role,
        floor: form.role === "resident" ? form.floor : null,
        pin: form.role === "admin" ? form.pin || null : null,
      },
    }),
    onSuccess: (u) => {
      toast("ok", `Usuario ${u.username} creado`);
      setForm({ username: "", password: "", role: "resident", floor: 2, pin: "" });
      void refresh();
    },
    onError: (err) => toast("error", errorMessage(err)),
  });
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: number; patch: Partial<{ role: Role; floor: number; active: boolean }> }) =>
      api<User>(`/users/${id}`, { method: "PATCH", json: patch }),
    onSuccess: () => void refresh(),
    onError: (err) => toast("error", errorMessage(err)),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  return (
    <>
      <PageHead title="Usuarios" meta="Administrador: todo · Vigilante: todo el edificio menos usuarios · Residente: su piso, la puerta principal y la cochera" />

      <section className="section">
        <div className="section__head"><h2>Nuevo usuario</h2></div>
        <form className="form-row" onSubmit={submit}>
          <label className="field">
            <span className="label">Usuario</span>
            <input required minLength={3} maxLength={50} pattern="[a-zA-Z0-9_.\-]+" value={form.username}
                   onChange={(e) => setForm({ ...form, username: e.target.value })} />
          </label>
          <label className="field">
            <span className="label">Contraseña</span>
            <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={form.password}
                   onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </label>
          <label className="field">
            <span className="label">Rol</span>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              <option value="resident">Residente</option>
              <option value="guard">Vigilante</option>
              <option value="admin">Administrador</option>
            </select>
          </label>
          {form.role === "resident" && (
            <label className="field">
              <span className="label">Piso</span>
              <select value={form.floor} onChange={(e) => setForm({ ...form, floor: Number(e.target.value) })}>
                {RESIDENT_FLOORS.map((f) => <option key={f} value={f}>{floorName(f)}</option>)}
              </select>
            </label>
          )}
          {form.role === "admin" && <label className="field">
            <span className="label">PIN de alarma</span>
            <input inputMode="numeric" pattern="\d{4,8}" maxLength={8} value={form.pin}
                   required={form.role === "admin"}
                   onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, "") })} />
          </label>}
          <button type="submit" className="btn btn--solid" disabled={create.isPending}>Crear</button>
        </form>
      </section>

      <section className="section">
        <div className="section__head"><h2>Cuentas</h2></div>
        {users.isLoading ? <Skeleton /> : users.error ? <Note tone="error">{errorMessage(users.error)}</Note> : !users.data?.length ? (
          <Empty title="No hay usuarios." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Usuario</th><th>Rol</th><th>Piso</th><th>Tarjetas</th><th>PIN</th><th>Alta</th><th>Estado</th></tr></thead>
              <tbody>
                {users.data.map((u) => (
                  <tr key={u.id}>
                    <td>{u.username}{u.id === me?.id && <span className="muted"> (tú)</span>}</td>
                    <td>
                      <label className="field">
                        <span className="sr-only">Rol de {u.username}</span>
                        <select value={u.role} disabled={update.isPending || u.id === me?.id}
                                onChange={(e) => {
                                  const role = e.target.value as Role;
                                  // Un residente siempre necesita piso: se propone el 2 y luego se cambia.
                                  update.mutate({ id: u.id, patch: role === "resident" ? { role, floor: u.floor ?? 2 } : { role } });
                                }}>
                          {(["admin", "guard", "resident"] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
                        </select>
                      </label>
                    </td>
                    <td>
                      {u.role === "resident" ? (
                        <label className="field">
                          <span className="sr-only">Piso de {u.username}</span>
                          <select value={u.floor ?? 2} disabled={update.isPending}
                                  onChange={(e) => update.mutate({ id: u.id, patch: { floor: Number(e.target.value) } })}>
                            {RESIDENT_FLOORS.map((f) => <option key={f} value={f}>{floorName(f)}</option>)}
                          </select>
                        </label>
                      ) : <span className="muted">Todo el edificio</span>}
                    </td>
                    <td>
                      {cardsOf(u.id).length ? cardsOf(u.id).map((c) => (
                        <span key={c.uid} className={`tag${c.active ? " tag--green" : " tag--red"}`} style={{ marginRight: 4 }}
                              title={c.uid}>{c.name}{c.active ? "" : " · bloq."}</span>
                      )) : <span className="muted">—</span>}
                    </td>
                    <td>{u.has_pin ? <span className="tag tag--green">Sí</span> : <span className="muted">—</span>}</td>
                    <td className="muted">{stamp(u.created_at)}</td>
                    <td>
                      <button type="button" className="btn btn--sm btn--ghost" disabled={update.isPending || u.id === me?.id}
                              onClick={() => update.mutate({ id: u.id, patch: { active: !u.active } })}>
                        {u.active ? "Desactivar" : "Activar"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
