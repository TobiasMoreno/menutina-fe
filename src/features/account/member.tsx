import type { ReactNode } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { api, isApiError, unwrap, type Schemas } from '@/api/client';
import { Button, buttonVariants } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import { useSession, useUserId } from '@/features/auth/session';

export type Profile = Schemas['ProfileDto'];
export const meKey = (userId: string) => ['user', userId, 'me'] as const;

/** Perfil propio. Si la identidad todavía no fue admitida, consume su invitación. */
async function loadMember(): Promise<Profile> {
  try {
    return await unwrap(api.GET('/api/v1/me'));
  } catch (error) {
    if (!isApiError(error, 'NOT_ADMITTED')) throw error;
    await unwrap(api.POST('/api/v1/admission'));
    return unwrap(api.GET('/api/v1/me'));
  }
}
export function useProfile() {
  const userId = useUserId();
  return useQuery({
    queryKey: meKey(userId),
    queryFn: loadMember,
    retry: (count, error) =>
      !isApiError(error) || (error.status >= 500 && count < 2),
    staleTime: 60_000,
  });
}

function Centered({ children }: { children: ReactNode }) {
  return (
    <main id="contenido" className="beta">
      {children}
    </main>
  );
}
const denied: Record<string, string> = {
  INVITATION_REQUIRED:
    'No encontramos una invitación vigente para esta cuenta de Google. Si recibiste una, ingresá con el mismo email.',
  INVITATION_EXPIRED: 'Tu invitación venció. Pedí una nueva a quien te invitó.',
  ACCOUNT_DELETED: 'Esta cuenta fue eliminada.',
};

/** Rutas privadas: exige sesión de Google y admisión confirmada por el servidor. */
export function RequireMember() {
  const { state, signOut } = useSession();
  const location = useLocation();
  if (state.status === 'loading')
    return (
      <Centered>
        <Status>Cargando tu sesión…</Status>
      </Centered>
    );
  if (state.status !== 'signed-in')
    return (
      <Navigate
        to={
          '/ingresar?volver=' +
          encodeURIComponent(location.pathname + location.search)
        }
        replace
      />
    );
  return <MemberGate onSignOut={signOut} />;
}
function MemberGate({ onSignOut }: { onSignOut: () => Promise<void> }) {
  const profile = useProfile();
  if (profile.isPending)
    return (
      <Centered>
        <Status>Preparando tu cuenta…</Status>
      </Centered>
    );
  if (profile.isError) {
    const error = profile.error;
    const code = isApiError(error) ? error.code : '';
    if (code === 'NETWORK')
      return (
        <Centered>
          <h1>Sin conexión</h1>
          <Status>
            No pudimos conectar con Menutina. Si descargaste tu menú, podés
            leerlo sin conexión.
          </Status>
          <div className="actions">
            <Link className={buttonVariants()} to="/app/sin-conexion">
              Ver lo descargado
            </Link>
            <Button variant="secondary" onClick={() => void profile.refetch()}>
              Reintentar
            </Button>
          </div>
        </Centered>
      );
    const message = denied[code];
    return (
      <Centered>
        <h1>{message ? 'Sin acceso a la beta' : 'Algo salió mal'}</h1>
        <Status tone="error">
          {message ??
            (error instanceof Error ? error.message : 'Error inesperado.')}
        </Status>
        <div className="actions">
          {!message && (
            <Button variant="secondary" onClick={() => void profile.refetch()}>
              Reintentar
            </Button>
          )}
          <Button variant="secondary" onClick={() => void onSignOut()}>
            Cerrar sesión
          </Button>
        </div>
      </Centered>
    );
  }
  return <Outlet context={profile.data} />;
}
