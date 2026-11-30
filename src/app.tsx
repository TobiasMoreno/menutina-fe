import { useEffect, useRef } from 'react';
import { Sprout, ArrowLeft } from 'lucide-react';
import { Routes, Route, Link, Outlet, useLocation } from 'react-router';
import { Welcome } from './pages/welcome';
import { Beta } from './pages/beta';
import { AccountDeletedPage, AppHome, ProfilePage } from './pages/app-pages';
import { AuthCallbackPage, LoginPage } from './features/auth/auth-pages';
import { RequireMember } from './features/account/member';
import { AccountPage } from './features/account/account-page';
import { OnboardingPage, PreferencesPage } from './features/preferences/pages';
import { GoalsPage } from './features/nutrition/goals-page';
import { AppLayout, AppNotices, OfflineLayout } from './layouts/app-layout';
import { MenuPage, PlanPage } from './features/planning/pages';
import { ShoppingPage } from './features/shopping/pages';
import { OfflinePage } from './features/offline/pages';
import {
  AdminSubscriptionsPage,
  SubscriptionPage,
} from './features/subscriptions/pages';
import {
  EditRecipePage,
  NewRecipePage,
  RecipeDetailPage,
  RecipeVersionPage,
  RecipesPage,
} from './features/recipes/pages';
import {
  EditorialDetailPage,
  EditorialDraftPage,
  EditorialListPage,
  EditorialNewPage,
  RequireAdmin,
} from './features/editorial/pages';

const titles: [RegExp, string][] = [
  [/^\/$/, 'Tu menú, tu rutina'],
  [/^\/beta$/, 'Beta privada'],
  [/^\/ingresar$/, 'Ingresar'],
  [/^\/auth\/callback$/, 'Ingresando'],
  [/^\/cuenta-eliminada$/, 'Cuenta eliminada'],
  [/^\/app$/, 'Inicio'],
  [/^\/app\/onboarding$/, 'Configurá tu hogar'],
  [/^\/app\/perfil$/, 'Perfil'],
  [/^\/app\/perfil\/preferencias$/, 'Preferencias'],
  [/^\/app\/perfil\/nutricion$/, 'Objetivos nutricionales'],
  [/^\/app\/perfil\/cuenta$/, 'Cuenta y datos'],
  [/^\/app\/perfil\/plan$/, 'Tu plan'],
  [/^\/app\/sin-conexion$/, 'Sin conexión'],
  [/^\/app\/admin\/planes$/, 'Planes asignados'],
  [/^\/app\/menu$/, 'Menú'],
  [/^\/app\/menu\/[^/]+$/, 'Propuesta de menú'],
  [/^\/app\/compras$/, 'Compras'],
  [/^\/app\/recetas$/, 'Recetas'],
  [/^\/app\/recetas\/nueva$/, 'Nueva receta'],
  [/^\/app\/recetas\/[^/]+\/editar$/, 'Editar receta'],
  [/^\/app\/recetas\/[^/]+\/versiones\/\d+$/, 'Versión anterior'],
  [/^\/app\/recetas\/[^/]+$/, 'Receta'],
  [/^\/app\/admin\/recetas$/, 'Catálogo editorial'],
  [/^\/app\/admin\/recetas\/nueva$/, 'Cargar receta'],
  [/^\/app\/admin\/recetas\/[^/]+\/editar$/, 'Nueva versión editorial'],
  [/^\/app\/admin\/recetas\/[^/]+$/, 'Revisión editorial'],
];

function PublicLayout() {
  return (
    <div className="shell">
      <a href="#contenido" className="skip">
        Saltar al contenido
      </a>
      <header>
        <Link to="/" className="brand" aria-label="Menutina, inicio">
          <Sprout aria-hidden />
          menutina
        </Link>
        <span className="edition">Beta privada</span>
      </header>
      <AppNotices offlineLink={false} />
      <Outlet />
    </div>
  );
}

export function App() {
  const { pathname } = useLocation();
  const prior = useRef(pathname);
  useEffect(() => {
    const title =
      titles.find(([pattern]) => pattern.test(pathname))?.[1] ??
      'Página no encontrada';
    document.title = title + ' · Menutina';
    if (prior.current !== pathname) {
      const main = document.querySelector('main');
      main?.setAttribute('tabindex', '-1');
      main?.focus();
      prior.current = pathname;
    }
  }, [pathname]);
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Welcome />} />
        <Route path="/beta" element={<Beta />} />
        <Route path="/ingresar" element={<LoginPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/cuenta-eliminada" element={<AccountDeletedPage />} />
        <Route
          path="*"
          element={
            <main id="contenido" className="beta">
              <h1>Página no encontrada</h1>
              <Link className="back" to="/">
                <ArrowLeft size={16} /> Volver al inicio
              </Link>
            </main>
          }
        />
      </Route>
      <Route element={<OfflineLayout />}>
        <Route path="/app/sin-conexion" element={<OfflinePage />} />
      </Route>
      <Route path="/app" element={<RequireMember />}>
        <Route element={<AppLayout />}>
          <Route index element={<AppHome />} />
          <Route path="onboarding" element={<OnboardingPage />} />
          <Route path="perfil" element={<ProfilePage />} />
          <Route path="perfil/preferencias" element={<PreferencesPage />} />
          <Route path="perfil/nutricion" element={<GoalsPage />} />
          <Route path="perfil/cuenta" element={<AccountPage />} />
          <Route path="perfil/plan" element={<SubscriptionPage />} />
          <Route path="menu" element={<MenuPage />} />
          <Route path="menu/:id" element={<PlanPage />} />
          <Route path="compras" element={<ShoppingPage />} />
          <Route path="recetas" element={<RecipesPage />} />
          <Route path="recetas/nueva" element={<NewRecipePage />} />
          <Route path="recetas/:id" element={<RecipeDetailPage />} />
          <Route path="recetas/:id/editar" element={<EditRecipePage />} />
          <Route
            path="recetas/:id/versiones/:version"
            element={<RecipeVersionPage />}
          />
          <Route path="admin" element={<RequireAdmin />}>
            <Route path="recetas" element={<EditorialListPage />} />
            <Route path="recetas/nueva" element={<EditorialNewPage />} />
            <Route path="recetas/:id" element={<EditorialDetailPage />} />
            <Route path="recetas/:id/editar" element={<EditorialDraftPage />} />
            <Route path="planes" element={<AdminSubscriptionsPage />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  );
}
