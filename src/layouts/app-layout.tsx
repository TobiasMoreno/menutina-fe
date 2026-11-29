import { NavLink, Outlet, useOutletContext } from 'react-router';
import { House, Sprout, UserRound } from 'lucide-react';
import type { Profile } from '@/features/account/member';

// Destinos disponibles. Menú, Recetas y Compras se agregan con sus flujos (F4–F7).
const destinations = [
  { to: '/app', label: 'Inicio', icon: House, end: true },
  { to: '/app/perfil', label: 'Perfil', icon: UserRound, end: false },
];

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
      <Outlet context={profile} />
    </div>
  );
}
