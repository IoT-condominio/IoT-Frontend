import { create } from "zustand";
import type { Role, User } from "./types";

const KEY = "sb.session";

interface Session {
  token: string | null;
  user: User | null;
  login: (token: string, user: User) => void;
  setUser: (user: User) => void;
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
  setUser: (user) =>
    set((s) => {
      localStorage.setItem(KEY, JSON.stringify({ token: s.token, user }));
      return { user };
    }),
  logout: () => {
    localStorage.removeItem(KEY);
    set({ token: null, user: null });
  },
}));

export const ROLE_LABEL: Record<Role, string> = { admin: "Administrador", guard: "Vigilante", resident: "Residente" };

/** Admin y vigilante ven y controlan todo el edificio. */
export function canOperate(user: User | null): boolean {
  return user?.role === "admin" || user?.role === "guard";
}

export function isResident(user: User | null): boolean {
  return user?.role === "resident";
}

/** ¿Puede este usuario encender o apagar las luces de ese piso? */
export function canControlFloor(user: User | null, floor: number): boolean {
  return canOperate(user) || (isResident(user) && user?.floor === floor);
}

export function floorName(floor: number | null | undefined): string {
  if (floor == null) return "—";
  return floor === 1 ? "Recepción" : `Piso ${floor}`;
}
