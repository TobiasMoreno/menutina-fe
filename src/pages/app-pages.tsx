import { useEffect } from 'react';
import { Link, useLocation, useOutletContext } from 'react-router';
import { useSession } from '@/features/auth/session';
import {
  ChevronRight,
  ClipboardList,
  Salad,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { Status } from '@/components/ui/status';
import { buttonVariants } from '@/components/ui/button';
import type { Profile } from '@/features/account/member';

export function AppHome() {
  const profile = useOutletContext<Profile>();
  const location = useLocation();
  const onboarded = (location.state as { onboarded?: boolean } | null)
    ?.onboarded;
  return (
    <main id="contenido" className="page">
      <h1>Hola</h1>
      {onboarded && (
        <Status tone="success">
          Listo, guardamos la configuración de tu hogar.
        </Status>
      )}
      {!profile.onboardingCompleted ? (
        <section className="card stack" aria-labelledby="home-start">
          <h2 id="home-start">Configurá tu hogar</h2>
          <p className="hint">
            Cuatro pasos: personas, restricciones, gustos y rutina. Lo podés
            cambiar cuando quieras.
          </p>
          <Link className={buttonVariants()} to="/app/onboarding">
            Empezar <ChevronRight size={18} aria-hidden />
          </Link>
        </section>
      ) : (
        <section className="card stack" aria-labelledby="home-next">
          <h2 id="home-next">Tu menú semanal</h2>
          <p className="hint">
            Tu hogar ya está configurado. La generación de menús y la lista de
            compras se habilitan en las próximas etapas de la beta.
          </p>
          {!profile.hasNutritionGoals && (
            <Link className="row-link" to="/app/perfil/nutricion">
              <Salad size={20} aria-hidden />
              <span>Sumar objetivos nutricionales (opcional)</span>
              <ChevronRight size={18} aria-hidden />
            </Link>
          )}
        </section>
      )}
    </main>
  );
}

export function ProfilePage() {
  const profile = useOutletContext<Profile>();
  const links = [
    {
      to: '/app/perfil/preferencias',
      icon: ClipboardList,
      title: 'Preferencias',
      detail: 'Hogar, alergias, gustos y rutina',
    },
    {
      to: '/app/perfil/nutricion',
      icon: Salad,
      title: 'Objetivos nutricionales',
      detail: profile.hasNutritionGoals ? 'Configurados' : 'Opcional',
    },
    {
      to: '/app/perfil/cuenta',
      icon: UserRound,
      title: 'Cuenta y datos',
      detail: 'Zona horaria, descarga, sesión y eliminación',
    },
  ];
  return (
    <main id="contenido" className="page">
      <h1>Perfil</h1>
      <ul className="link-list">
        {links.map(({ to, icon: Icon, title, detail }) => (
          <li key={to}>
            <Link className="row-link" to={to}>
              <Icon size={22} aria-hidden />
              <span>
                <strong>{title}</strong>
                <small>{detail}</small>
              </span>
              <ChevronRight size={18} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
      {profile.role === 'ADMIN' && (
        <p className="hint">
          <ShieldCheck size={16} aria-hidden /> Tenés rol de administración.
        </p>
      )}
    </main>
  );
}

export function AccountDeletedPage() {
  const location = useLocation();
  const { signOut } = useSession();
  const state = location.state as {
    pending?: boolean;
    signOut?: boolean;
  } | null;
  const pending = state?.pending;
  const shouldSignOut = state?.signOut;
  useEffect(() => {
    // Borra sesión, caché y datos locales de la cuenta eliminada.
    if (shouldSignOut) void signOut();
  }, [shouldSignOut, signOut]);
  return (
    <main id="contenido" className="beta">
      <h1>Cuenta eliminada</h1>
      <Status tone="success">
        Eliminamos tus datos de Menutina y cerramos tu sesión en este
        dispositivo.
      </Status>
      {pending && (
        <p>
          La baja de tu identidad en el servicio de ingreso quedó pendiente y se
          completa automáticamente. Mientras tanto, nadie puede acceder a tu
          cuenta.
        </p>
      )}
      <Link className="back" to="/">
        Volver al inicio
      </Link>
    </main>
  );
}
