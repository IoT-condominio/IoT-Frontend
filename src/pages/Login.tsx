import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { api, errorMessage } from "../lib/api";
import { useSession } from "../lib/session";
import type { User } from "../lib/types";
import { BrandMark, Note } from "../components/ui";

/** Silueta del edificio: 4 pisos x 5 ambientes, con algunas ventanas encendidas. */
function Facade() {
  const lit = new Set(["4-2", "3-4", "3-5", "2-1", "1-3", "1-4"]);
  return (
    <svg className="login__building" viewBox="0 0 200 230" aria-hidden="true">
      <rect x="10" y="14" width="180" height="200" fill="none" stroke="#f4f1ea" strokeWidth="2" />
      <line x1="2" y1="214" x2="198" y2="214" stroke="#f4f1ea" strokeWidth="3" />
      {[4, 3, 2, 1].map((floor, row) =>
        [1, 2, 3, 4, 5].map((room) => {
          const on = lit.has(`${floor}-${room}`);
          return (
            <rect key={`${floor}-${room}`} x={22 + (room - 1) * 33} y={26 + row * 47} width="24" height="32"
                  fill={on ? "#f0a22e" : "none"} stroke={on ? "#ffd27a" : "#85806f"} strokeWidth="1.5" />
          );
        }),
      )}
      {[1, 2, 3].map((i) => (
        <line key={i} x1="10" y1={14 + i * 47 + 3} x2="190" y2={14 + i * 47 + 3} stroke="#4f4b44" strokeWidth="1" />
      ))}
    </svg>
  );
}

export function Login() {
  const token = useSession((s) => s.token);
  const login = useSession((s) => s.login);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (token) return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ access_token: string; user: User }>("/auth/login", {
        method: "POST",
        json: { username: username.trim(), password },
      });
      login(res.access_token, res.user);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <section className="login__art" aria-hidden="true">
        <span className="label">Alzado principal · esc. 1:50</span>
        <Facade />
        <span className="login__caption">4 pisos · 20 ambientes · acceso RFID · cochera · cámara</span>
      </section>
      <section className="login__panel">
        <BrandMark />
        <h1>Consola del edificio</h1>
        {error && <Note tone="error">{error}</Note>}
        <form className="login__form" onSubmit={submit}>
          <label className="field">
            <span className="label">Usuario</span>
            <input autoComplete="username" required autoFocus value={username}
                   onChange={(e) => setUsername(e.target.value)} />
          </label>
          <label className="field">
            <span className="label">Contraseña</span>
            <input type="password" autoComplete="current-password" required value={password}
                   onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button type="submit" className="btn btn--solid" disabled={busy}>
            {busy ? "Entrando…" : "Entrar"}
          </button>
        </form>
      </section>
    </div>
  );
}
