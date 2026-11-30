import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { purgeOffline } from '@/features/offline/store';

const RETURN_KEY = 'menutina:return-to';
export type SessionState =
  | { status: 'unconfigured' }
  | { status: 'loading' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; userId: string };
interface SessionApi {
  state: SessionState;
  signIn(returnTo?: string): Promise<void>;
  signOut(): Promise<void>;
}
const SessionContext = createContext<SessionApi | null>(null);

/** Sólo rutas internas de la app; evita redirecciones abiertas. */
export function safeReturn(value: string | null | undefined): string {
  return value && /^\/app(?:[/?#]|$)/.test(value) && !value.startsWith('//')
    ? value
    : '/app';
}
export function takeReturnTo(): string {
  let value: string | null = null;
  try {
    value = sessionStorage.getItem(RETURN_KEY);
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // Almacenamiento bloqueado: volvemos al inicio de la app.
  }
  return safeReturn(value);
}
/**
 * Titular de la sesión guardada aunque su token no se haya podido renovar (por ejemplo,
 * sin conexión). Cerrar sesión borra esta clave junto con la descarga.
 */
export function storedUserId(): string | null {
  try {
    for (const key of Object.keys(localStorage)) {
      if (!/^sb-.+-auth-token$/.test(key)) continue;
      const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      const id = (value as { user?: { id?: unknown } } | null)?.user?.id;
      if (typeof id === 'string') return id;
    }
  } catch {
    // Almacenamiento bloqueado o dañado: no hay titular local.
  }
  return null;
}
/** Elimina datos privados del dispositivo: caché, retorno y claves de sesión. */
function purgeLocal() {
  try {
    sessionStorage.removeItem(RETURN_KEY);
    for (const key of Object.keys(localStorage))
      if (key.startsWith('sb-')) localStorage.removeItem(key);
  } catch {
    // Sin acceso al almacenamiento no hay nada persistido que borrar.
  }
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SessionState>(
    supabase ? { status: 'loading' } : { status: 'unconfigured' },
  );
  // undefined: todavía no se evaluó ninguna sesión, así la primera siempre se procesa.
  const current = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!supabase) return;
    const apply = (session: Session | null) => {
      const userId = session?.user.id ?? null;
      // Cambio de cuenta o salida: nada de la identidad anterior queda en memoria.
      if (current.current !== userId) {
        void queryClient.cancelQueries();
        queryClient.clear();
        current.current = userId;
        // La descarga sin conexión de otra cuenta se borra antes de mostrar nada.
        if (userId) void purgeOffline(userId);
        else if (!storedUserId()) void purgeOffline();
      }
      setState(
        userId ? { status: 'signed-in', userId } : { status: 'signed-out' },
      );
    };
    void supabase.auth.getSession().then(({ data }) => apply(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, session) =>
      apply(session),
    );
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  const signIn = useCallback(async (returnTo?: string) => {
    if (!supabase) return;
    try {
      sessionStorage.setItem(RETURN_KEY, safeReturn(returnTo));
    } catch {
      // Sin almacenamiento se vuelve al inicio de la app.
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/auth/callback' },
    });
    if (error) throw error;
  }, []);
  const signOut = useCallback(async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    try {
      await supabase?.auth.signOut({ scope: 'local' });
    } finally {
      purgeLocal();
      await purgeOffline();
      current.current = null;
      setState(
        supabase ? { status: 'signed-out' } : { status: 'unconfigured' },
      );
    }
  }, [queryClient]);
  const value = useMemo(
    () => ({ state, signIn, signOut }),
    [state, signIn, signOut],
  );
  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}
export function useSession(): SessionApi {
  const value = useContext(SessionContext);
  if (!value) throw new Error('SessionProvider ausente.');
  return value;
}
/** Identificador para prefijar claves privadas de TanStack Query. */
export function useUserId(): string {
  const { state } = useSession();
  if (state.status !== 'signed-in') throw new Error('Sesión requerida.');
  return state.userId;
}
