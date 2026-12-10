import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
import "@fontsource/ibm-plex-mono/600.css";
import "./styles.css";

import { queryClient } from "./lib/queryClient";
import { canOperate, useSession } from "./lib/session";
import { Shell } from "./components/Shell";
import { Login } from "./pages/Login";
import { Overview } from "./pages/Overview";
import { Lighting } from "./pages/Lighting";
import { Security } from "./pages/Security";
import { Garage } from "./pages/Garage";
import { Camera } from "./pages/Camera";
import { Events } from "./pages/Events";
import { Devices } from "./pages/Devices";
import { Users } from "./pages/Users";
import { MyFloor } from "./pages/MyFloor";
import { Entries } from "./pages/Entries";
import { Account } from "./pages/Account";
import { Note, PageHead } from "./components/ui";

function RequireAuth({ children }: { children: ReactNode }) {
  const token = useSession((s) => s.token);
  return token ? children : <Navigate to="/entrar" replace />;
}

function AdminOnly({ children }: { children: ReactNode }) {
  const isAdmin = useSession((s) => s.user?.role === "admin");
  if (isAdmin) return children;
  return (
    <>
      <PageHead title="Acceso restringido" />
      <Note>Esta sección es solo para administradores. Pide a un administrador que cambie tu rol si la necesitas.</Note>
    </>
  );
}

/** Secciones de todo el edificio: solo administración y vigilancia. */
function OperatorOnly({ children }: { children: ReactNode }) {
  const user = useSession((s) => s.user);
  return canOperate(user) ? children : <Navigate to="/" replace />;
}

function Home() {
  const user = useSession((s) => s.user);
  return canOperate(user) ? <Overview /> : <MyFloor />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/entrar" element={<Login />} />
          <Route element={<RequireAuth><Shell /></RequireAuth>}>
            <Route index element={<Home />} />
            <Route path="iluminacion" element={<OperatorOnly><Lighting /></OperatorOnly>} />
            <Route path="seguridad" element={<OperatorOnly><Security /></OperatorOnly>} />
            <Route path="cochera" element={<OperatorOnly><Garage /></OperatorOnly>} />
            <Route path="camara" element={<OperatorOnly><Camera /></OperatorOnly>} />
            <Route path="entradas" element={<Entries />} />
            <Route path="registro" element={<Events />} />
            <Route path="eventos" element={<Navigate to="/registro" replace />} />
            <Route path="cuenta" element={<Account />} />
            <Route path="dispositivos" element={<OperatorOnly><Devices /></OperatorOnly>} />
            <Route path="usuarios" element={<AdminOnly><Users /></AdminOnly>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
