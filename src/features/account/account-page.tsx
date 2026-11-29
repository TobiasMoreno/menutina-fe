import { useEffect, useId, useRef, useState } from 'react';
import {
  Link,
  useNavigate,
  useOutletContext,
  useSearchParams,
} from 'react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Download, LogOut, Trash2 } from 'lucide-react';
import { api, isApiError, unwrap } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import { useSession, useUserId } from '@/features/auth/session';
import { meKey, type Profile } from './member';

function timeZones(current: string): string[] {
  const all =
    typeof Intl.supportedValuesOf === 'function'
      ? Intl.supportedValuesOf('timeZone')
      : [];
  const list = all.filter((z) => z.startsWith('America/'));
  return [...new Set([current, 'America/Argentina/Cordoba', ...list])];
}

export function AccountPage() {
  const profile = useOutletContext<Profile>();
  const { signOut } = useSession();
  return (
    <main id="contenido" className="page">
      <Link className="back" to="/app/perfil">
        <ArrowLeft size={16} aria-hidden /> Perfil
      </Link>
      <h1>Cuenta y datos</h1>
      <TimeZoneCard profile={profile} />
      <ExportCard />
      <section className="card stack" aria-labelledby="account-session">
        <h2 id="account-session">Sesión</h2>
        <p className="hint">
          Al cerrar sesión borramos de este dispositivo tus datos guardados.
        </p>
        <div className="actions">
          <Button variant="secondary" onClick={() => void signOut()}>
            <LogOut size={18} aria-hidden /> Cerrar sesión
          </Button>
        </div>
      </section>
      <DeleteCard />
    </main>
  );
}

function TimeZoneCard({ profile }: { profile: Profile }) {
  const userId = useUserId();
  const client = useQueryClient();
  const id = useId();
  const [value, setValue] = useState(profile.timeZone);
  const save = useMutation({
    mutationFn: (timeZone: string) =>
      unwrap(api.PATCH('/api/v1/me', { body: { timeZone } })),
    onSuccess: (data) => client.setQueryData(meKey(userId), data),
  });
  return (
    <section className="card stack" aria-labelledby="account-tz">
      <h2 id="account-tz">Zona horaria</h2>
      <div className="field">
        <label htmlFor={id}>Zona para las fechas de tu menú</label>
        <select
          id={id}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        >
          {timeZones(profile.timeZone).map((z) => (
            <option key={z} value={z}>
              {z.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
      </div>
      {save.isError && (
        <Status tone="error">No pudimos guardar la zona horaria.</Status>
      )}
      {save.isSuccess && (
        <Status tone="success">Zona horaria actualizada.</Status>
      )}
      <div className="actions">
        <Button
          variant="secondary"
          disabled={save.isPending || value === profile.timeZone}
          onClick={() => save.mutate(value)}
        >
          Guardar zona
        </Button>
      </div>
    </section>
  );
}

function ExportCard() {
  const download = useMutation({
    mutationFn: async () => {
      const blob = await unwrap(
        api.GET('/api/v1/me/export', { parseAs: 'blob' }),
      );
      const url = URL.createObjectURL(blob as Blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'menutina-datos.json';
      link.click();
      URL.revokeObjectURL(url);
    },
  });
  return (
    <section className="card stack" aria-labelledby="account-export">
      <h2 id="account-export">Tus datos</h2>
      <p className="hint">
        Descargá en un archivo todo lo que Menutina guarda sobre vos.
      </p>
      {download.isError && (
        <Status tone="error">No pudimos generar la descarga.</Status>
      )}
      <div className="actions">
        <Button
          variant="secondary"
          disabled={download.isPending}
          onClick={() => download.mutate()}
        >
          <Download size={18} aria-hidden />
          {download.isPending ? 'Preparando…' : 'Descargar mis datos'}
        </Button>
      </div>
    </section>
  );
}

function DeleteCard() {
  const { signIn } = useSession();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [open, setOpen] = useState(params.get('eliminar') === '1');
  const [confirm, setConfirm] = useState('');
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  const remove = useMutation({
    mutationFn: () =>
      unwrap(api.DELETE('/api/v1/me', { body: { confirm: 'ELIMINAR' } })),
    // La página pública de destino cierra la sesión local al montarse; cerrarla acá
    // haría que el guard de la zona privada redirija antes de navegar.
    onSuccess: (result) =>
      void navigate('/cuenta-eliminada', {
        replace: true,
        state: { pending: result.status === 'PENDING', signOut: true },
      }),
  });
  const needsReauth = isApiError(remove.error, 'REAUTHENTICATION_REQUIRED');
  return (
    <section
      className="card card-danger stack"
      aria-labelledby="account-delete"
    >
      <h2 id="account-delete">Eliminar cuenta</h2>
      <p className="hint">
        Borra tu cuenta, tus preferencias, restricciones y objetivos. No se
        puede deshacer.
      </p>
      {!open ? (
        <div className="actions">
          <Button variant="secondary" onClick={() => setOpen(true)}>
            <Trash2 size={18} aria-hidden /> Eliminar mi cuenta
          </Button>
        </div>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (confirm.trim() === 'ELIMINAR') remove.mutate();
          }}
        >
          <div className="field">
            <label htmlFor={inputId}>Escribí ELIMINAR para confirmar</label>
            <input
              id={inputId}
              ref={input}
              autoComplete="off"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          {needsReauth ? (
            <>
              <Status tone="error">
                Por seguridad, volvé a ingresar con Google y confirmá de nuevo.
              </Status>
              <div className="actions">
                <Button
                  onClick={() => void signIn('/app/perfil/cuenta?eliminar=1')}
                >
                  Volver a ingresar con Google
                </Button>
              </div>
            </>
          ) : (
            remove.isError && (
              <Status tone="error">
                {isApiError(remove.error)
                  ? remove.error.message
                  : 'No pudimos eliminar la cuenta.'}
              </Status>
            )
          )}
          <div className="actions">
            <Button
              type="submit"
              className="button-danger"
              disabled={confirm.trim() !== 'ELIMINAR' || remove.isPending}
            >
              {remove.isPending ? 'Eliminando…' : 'Eliminar definitivamente'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setOpen(false);
                setConfirm('');
                remove.reset();
              }}
            >
              Cancelar
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
