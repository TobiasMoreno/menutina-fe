import { useEffect, useRef } from 'react';
import { Sprout, ArrowLeft } from 'lucide-react';
import { Routes, Route, Link, useLocation } from 'react-router';
import { Welcome } from './pages/welcome';
import { Beta } from './pages/beta';
export function App() {
  const { pathname } = useLocation();
  const prior = useRef(pathname);
  useEffect(() => {
    document.title =
      (pathname === '/beta'
        ? 'Beta privada'
        : pathname === '/'
          ? 'Tu menú, tu rutina'
          : 'Página no encontrada') + ' · Menutina';
    if (prior.current !== pathname) {
      const main = document.querySelector('main');
      main?.setAttribute('tabindex', '-1');
      main?.focus();
      prior.current = pathname;
    }
  }, [pathname]);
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
      <Routes>
        <Route path="/" element={<Welcome />} />
        <Route path="/beta" element={<Beta />} />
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
      </Routes>
    </div>
  );
}
