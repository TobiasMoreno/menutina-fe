import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, LogIn } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import { safeReturn, takeReturnTo, useSession } from './session';
import { supabase } from '@/lib/supabase';

export function LoginPage() {
  const { state, signIn } = useSession();
  const [params] = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const returnTo = safeReturn(params.get('volver'));
  if (state.status === 'signed-in') return <Navigate to={returnTo} replace />;
  return (
    <main id="contenido" className="beta">
      <Link className="back" to="/">
        <ArrowLeft size={16} aria-hidden /> Volver al inicio
      </Link>
      <h1>Ingresar</h1>
      <p>
        Menutina está en beta privada. Ingresá con la cuenta de Google en la que
        recibiste tu invitación.
      </p>
      {state.status === 'unconfigured' ? (
        <Status tone="error">
          El ingreso no está configurado en este entorno. Revisá las variables
          de Supabase del frontend.
        </Status>
      ) : (
        <>
          <Button
            disabled={pending || state.status === 'loading'}
            onClick={async () => {
              setError(null);
              setPending(true);
              try {
                await signIn(returnTo);
              } catch {
                setError(
                  'No pudimos iniciar el ingreso con Google. Probá de nuevo.',
                );
                setPending(false);
              }
            }}
          >
            <LogIn size={18} aria-hidden />
            {pending ? 'Abriendo Google…' : 'Ingresar con Google'}
          </Button>
          {error && <Status tone="error">{error}</Status>}
        </>
      )}
    </main>
  );
}

/** Retorno de Google: supabase-js canjea el código PKCE y persiste la sesión. */
export function AuthCallbackPage() {
  const { state } = useSession();
  const navigate = useNavigate();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('error')) setFailed(true);
  }, []);
  useEffect(() => {
    if (state.status === 'signed-in')
      void navigate(takeReturnTo(), { replace: true });
    if (state.status === 'signed-out' && supabase) {
      // Sin código válido no hay sesión: damos un margen al canje antes de informar.
      const timer = setTimeout(() => setFailed(true), 4000);
      return () => clearTimeout(timer);
    }
  }, [state, navigate]);
  return (
    <main id="contenido" className="beta">
      <h1>Ingresando…</h1>
      {failed ? (
        <>
          <Status tone="error">
            No pudimos completar el ingreso con Google.
          </Status>
          <Link className="back" to="/ingresar">
            Volver a intentar
          </Link>
        </>
      ) : (
        <Status>Estamos confirmando tu cuenta.</Status>
      )}
    </main>
  );
}
