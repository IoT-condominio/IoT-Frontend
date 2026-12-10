import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, Info, X } from "lucide-react";
import { API_URL } from "../lib/api";
import { useSession } from "../lib/session";
import { useLive } from "../lib/live";

export function BrandMark({ className = "brand__mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="5" fill="#1d1c1a" />
      <rect x="8" y="7" width="16" height="19" fill="none" stroke="#f4f1ea" strokeWidth="2" />
      <rect x="11" y="10" width="3" height="3" fill="#f4f1ea" />
      <rect x="18" y="10" width="3" height="3" fill="#f0a22e" />
      <rect x="11" y="15" width="3" height="3" fill="#f0a22e" />
      <rect x="18" y="15" width="3" height="3" fill="#f4f1ea" />
      <rect x="14" y="20" width="4" height="6" fill="#f4f1ea" />
    </svg>
  );
}

export function PageHead({ title, meta, children }: { title: string; meta?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-head">
      <div>
        <h1>{title}</h1>
        {meta && <div className="page-head__meta muted">{meta}</div>}
      </div>
      {children && <div className="page-head__actions">{children}</div>}
    </header>
  );
}

export function Note({ tone = "info", children, action }: { tone?: "info" | "warn" | "error"; children: ReactNode; action?: ReactNode }) {
  const Icon = tone === "info" ? Info : AlertTriangle;
  return (
    <div className={`note${tone !== "info" ? ` note--${tone}` : ""}`} role={tone === "error" ? "alert" : undefined}>
      <Icon aria-hidden="true" />
      <div>{children}</div>
      {action}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div aria-busy="true" aria-label="Cargando">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton" style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  );
}

/** Imagen que necesita el token (las capturas no son publicas). */
export function AuthImage({ path, alt }: { path: string; alt: string }) {
  const token = useSession((s) => s.token);
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    fetch(`${API_URL}/api/v1${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path, token]);

  if (failed) return <span className="muted">No se pudo cargar</span>;
  if (!src) return <span className="muted">Cargando…</span>;
  return <img src={src} alt={alt} />;
}

/** Dialogo nativo: gestiona foco, Escape y fondo sin dependencias. */
export function Dialog({ open, onClose, className, labelledBy, children }: {
  open: boolean;
  onClose: () => void;
  className?: string;
  labelledBy?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className={className} aria-labelledby={labelledBy} onClose={onClose}
            onClick={(e) => e.target === ref.current && onClose()}>
      {open && children}
    </dialog>
  );
}

export function Toasts() {
  const toasts = useLive((s) => s.toasts);
  const drop = useLive((s) => s.dropToast);
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast${t.tone === "error" ? " toast--error" : ""}`}>
          <span>{t.text}</span>
          <button type="button" onClick={() => drop(t.id)} aria-label="Cerrar aviso">
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
