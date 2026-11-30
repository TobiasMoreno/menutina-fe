import { useEffect } from 'react';
import { Link, useLocation, useOutletContext } from 'react-router';
import { useSession } from '@/features/auth/session';
import {
  BadgeCheck,
  BookOpen,
  CalendarDays,
  CloudDownload,
  ChevronRight,
  ClipboardList,
  Salad,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { Status } from '@/components/ui/status';
import { buttonVariants } from '@/components/ui/button';
import type { Profile } from '@/features/account/member';
import { useActivePlan } from '@/features/planning/queries';
import { itemState, localToday, slotLabels } from '@/features/planning/model';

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
        <>
          <TodayMeals />
          <section className="card stack" aria-labelledby="home-next">
            <h2 id="home-next">Planificá</h2>
            <p className="hint">
              Generá una propuesta de almuerzos y cenas y activala. Después
              revisá la lista de compras.
            </p>
            <Link className={buttonVariants()} to="/app/menu">
              Generar menú <ChevronRight size={18} aria-hidden />
            </Link>
            <Link className="row-link" to="/app/recetas">
              <BookOpen size={20} aria-hidden />
              <span>Ver recetas</span>
              <ChevronRight size={18} aria-hidden />
            </Link>
            {!profile.hasNutritionGoals && (
              <Link className="row-link" to="/app/perfil/nutricion">
                <Salad size={20} aria-hidden />
                <span>Sumar objetivos nutricionales (opcional)</span>
                <ChevronRight size={18} aria-hidden />
              </Link>
            )}
          </section>
        </>
      )}
    </main>
  );
}

/** Comidas de hoy del menú activo; nada si no hay menú o no incluye hoy. */
function TodayMeals() {
  const active = useActivePlan();
  const today = localToday();
  const items = active.data?.items.filter((i) => i.date === today) ?? [];
  if (!active.data || items.length === 0) return null;
  return (
    <section className="card stack" aria-labelledby="home-today">
      <h2 id="home-today">Hoy</h2>
      <ul className="plan-slots">
        {items.map((item) => (
          <li key={item.id}>
            <span className="eyebrow">{slotLabels[item.slot]}</span>
            {item.status === 'PLANNED' && item.recipe ? (
              <Link to={'/app/recetas/' + item.recipe.recipeId}>
                {item.recipe.title}
              </Link>
            ) : (
              <span className="hint">{itemState(item).label}</span>
            )}
          </li>
        ))}
      </ul>
      <Link className="row-link" to={'/app/menu/' + active.data.id}>
        <CalendarDays size={20} aria-hidden />
        <span>Ver el menú completo</span>
        <ChevronRight size={18} aria-hidden />
      </Link>
    </section>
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
      to: '/app/perfil/plan',
      icon: BadgeCheck,
      title: 'Tu plan',
      detail: 'Comparar Free y Premium y simular un cambio',
    },
    {
      to: '/app/sin-conexion',
      icon: CloudDownload,
      title: 'Usar sin conexión',
      detail: 'Descargar el menú, las compras y sus recetas',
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
        <section className="stack" aria-labelledby="administracion">
          <h2 id="administracion" className="subheading">
            <ShieldCheck size={16} aria-hidden /> Administración
          </h2>
          <Link className="row-link" to="/app/admin/recetas">
            <BookOpen size={22} aria-hidden />
            <span>
              <strong>Catálogo editorial</strong>
              <small>Cargar, revisar y publicar recetas</small>
            </span>
            <ChevronRight size={18} aria-hidden />
          </Link>
          <Link className="row-link" to="/app/admin/planes">
            <BadgeCheck size={22} aria-hidden />
            <span>
              <strong>Planes asignados</strong>
              <small>Asignar Free o Premium con auditoría</small>
            </span>
            <ChevronRight size={18} aria-hidden />
          </Link>
        </section>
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
