import { NavLink, Outlet } from "react-router-dom";
import {
  Activity, Camera, Car, Cpu, DoorOpen, Home, LayoutGrid, Lightbulb, LogOut, ShieldCheck, UserRound, Users, WifiOff,
} from "lucide-react";
import { useLive, useLiveConnection } from "../lib/live";
import { canOperate, floorName, ROLE_LABEL, useSession } from "../lib/session";
import { BrandMark, Toasts } from "./ui";
import { IntrusionAlert } from "./IntrusionAlert";

function Nav() {
  const user = useSession((s) => s.user);
  const isAdmin = user?.role === "admin";
  const alarm = useLive((s) => Boolean(s.security?.data.alarm));
  if (!canOperate(user)) {
    return (
      <nav className="nav" aria-label="Secciones">
        <NavLink to="/" end><Home aria-hidden="true" />Mi piso</NavLink>
        <NavLink to="/entradas"><DoorOpen aria-hidden="true" />Entradas</NavLink>
        <NavLink to="/registro"><Activity aria-hidden="true" />Registro</NavLink>
        <NavLink to="/cuenta"><UserRound aria-hidden="true" />Mi cuenta</NavLink>
      </nav>
    );
  }
  return (
    <nav className="nav" aria-label="Secciones">
      <NavLink to="/" end><LayoutGrid aria-hidden="true" />Resumen</NavLink>
      <NavLink to="/iluminacion"><Lightbulb aria-hidden="true" />Iluminación</NavLink>
      <NavLink to="/seguridad">
        <ShieldCheck aria-hidden="true" />Seguridad
        {alarm && <span className="nav__flag" aria-label="Alarma activa" />}
      </NavLink>
      <NavLink to="/cochera"><Car aria-hidden="true" />Cochera</NavLink>
      <NavLink to="/camara"><Camera aria-hidden="true" />Cámara</NavLink>
      <NavLink to="/entradas"><DoorOpen aria-hidden="true" />Entradas</NavLink>
      <NavLink to="/registro"><Activity aria-hidden="true" />Registro</NavLink>
      <NavLink to="/dispositivos"><Cpu aria-hidden="true" />Dispositivos</NavLink>
      {isAdmin && <NavLink to="/usuarios"><Users aria-hidden="true" />Usuarios</NavLink>}
      <NavLink to="/cuenta"><UserRound aria-hidden="true" />Mi cuenta</NavLink>
    </nav>
  );
}

function Brand() {
  return (
    <NavLink to="/" className="brand" aria-label="Inicio">
      <BrandMark />
      <span>
        <span className="brand__name">Edificio</span>
        <br />
        <span className="brand__sub">CONSOLA · 4 PISOS</span>
      </span>
    </NavLink>
  );
}

export function Shell() {
  const user = useSession((s) => s.user);
  const logout = useSession((s) => s.logout);
  const stream = useLive((s) => s.streamConnected);
  const broker = useLive((s) => s.brokerConnected);
  const loaded = useLive((s) => s.loaded);
  useLiveConnection(Boolean(user));

  const linkProblem = loaded && (!stream ? "Sin conexión en tiempo real con el servidor. Reintentando…"
    : !broker ? "El servidor no está conectado al broker MQTT: las órdenes no llegarán a los dispositivos." : null);

  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <Nav />
        <div className="sidebar__foot">
          <div className="links" aria-label="Estado de conexión">
            <span className="link-row"><span className={`dot ${stream ? "dot--on" : "dot--off"}`} />Tiempo real</span>
            <span className="link-row"><span className={`dot ${broker ? "dot--on" : "dot--off"}`} />Broker MQTT</span>
          </div>
          <div className="who">
            <div>
              <div className="who__name">{user?.username}</div>
              <div className="label">{user && ROLE_LABEL[user.role]}{user?.floor ? ` · ${floorName(user.floor)}` : ""}</div>
            </div>
            <button type="button" className="btn btn--sm btn--ghost" onClick={logout} aria-label="Cerrar sesión">
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      <div>
        <header className="topbar">
          <div className="topbar__row">
            <Brand />
            <button type="button" className="btn btn--sm btn--ghost" onClick={logout}>
              <LogOut size={15} /> Salir
            </button>
          </div>
          <Nav />
        </header>
        {linkProblem && (
          <div className="offline-bar" role="status">
            <WifiOff aria-hidden="true" />
            {linkProblem}
          </div>
        )}
        <main className="main">
          <Outlet />
        </main>
      </div>

      <IntrusionAlert />
      <Toasts />
    </div>
  );
}
