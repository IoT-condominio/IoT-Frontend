import { create } from "zustand";
import type { Role, User } from "./types";

const KEY = "sb.session";

interface Session {
  token: string | null;
  user: User | null;
  login: (token: string, user: User) => void;
  logout: () => void;
}

function load(): Pick<Session, "token" | "user"> {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* sesión corrupta: se ignora */
  }
  return { token: null, user: null };
}

export const useSession = create<Session>((set) => ({
  ...load(),
  login: (token, user) => {
    localStorage.setItem(KEY, JSON.stringify({ token, user }));
    set({ token, user });
  },
  logout: () => {
    localStorage.removeItem(KEY);
    set({ token: null, user: null });
  },
}));

export const ROLE_LABEL: Record<Role, string> = { admin: "Administrador", guard: "Guardia", viewer: "Visor" };

export function canOperate(user: User | null): boolean {
  return user?.role === "admin" || user?.role === "guard";
}
