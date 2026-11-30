import { Link, NavLink, Outlet, useOutletContext } from 'react-router';
import {
  BookOpen,
  CalendarDays,
  House,
  RefreshCw,
  ShoppingBasket,
  Sprout,
  UserRound,
  WifiOff,
} from 'lucide-react';
import type { Profile } from '@/features/account/member';
import { Button } from '@/components/ui/button';
import { applyUpdate, useOnline, useUpdateAvailable } from '@/pwa/register';

// Navegación inferior móvil y encabezado en escritorio (DESIGN_SYSTEM.md).
const destinations = [
  { to: '/app', label: 'Inicio', icon: House, end: true },
  { to: '/app/menu', label: 'Menú', icon: CalendarDays, end: false },
  { to: '/app/recetas', label: 'Recetas', icon: BookOpen, end: false },
  { to: '/app/compras', label: 'Compras', icon: ShoppingBasket, end: false },
  { to: '/app/perfil', label: 'Perfil', icon: UserRound, end: false },
];

/** Avisos globales: nueva versión instalada y pérdida de conexión. */
export function AppNotices({ offlineLink = true }: { offlineLink?: boolean }) {
  const update = useUpdateAvailable();
  const online = useOnline();
  return (
    <>
      {update && (
        <div className="notice" role="status">
          <RefreshCw size={18} aria-hidden />
          <span>Hay una versión nueva de Menutina.</span>
          <Button variant="secondary" onClick={applyUpdate}>
            Actualizar
          </Button>
        </div>
      )}
      {!online && (
        <div className="notice" role="status">
          <WifiOff size={18} aria-hidden />
          <span>
            Estás sin conexión. Los cambios no se pueden guardar.
            {offlineLink && (
              <>
                {' '}
                <Link to="/app/sin-conexion">Ver lo descargado</Link>
              </>
            )}
          </span>
        </div>
      )}
    </>
  );
}

export function AppLayout() {
  const profile = useOutletContext<Profile>();
  return (
    <div className="app-shell">
      <a href="#contenido" className="skip">
        Saltar al contenido
      </a>
      <header className="app-header">
        <NavLink to="/app" className="brand" aria-label="Menutina, inicio">
          <Sprout aria-hidden />
          menutina
        </NavLink>
        <nav aria-label="Principal" className="app-nav">
          <ul>
            {destinations.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink to={to} end={end}>
                  <Icon size={22} aria-hidden />
                  <span>{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <AppNotices />
      <Outlet context={profile} />
    </div>
  );
}

/** Lectura sin conexión: no depende de la API ni de la admisión. */
export function OfflineLayout() {
  return (
    <div className="app-shell">
      <a href="#contenido" className="skip">
        Saltar al contenido
      </a>
      <header className="app-header">
        <Link to="/app" className="brand" aria-label="Menutina, inicio">
          <Sprout aria-hidden />
          menutina
        </Link>
      </header>
      <AppNotices offlineLink={false} />
      <Outlet />
    </div>
  );
}
