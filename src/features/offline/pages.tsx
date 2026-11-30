import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { CloudDownload, Trash2, WifiOff } from 'lucide-react';
import { api, isApiError, unwrap } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import { storedUserId, useSession } from '@/features/auth/session';
import { formatDate, slotLabels } from '@/features/planning/model';
import { formatQuantity } from '@/features/recipes/model';
import { useOnline } from '@/pwa/register';
import {
  isExpired,
  loadSnapshot,
  OFFLINE_MAX_AGE_DAYS,
  purgeOffline,
  saveSnapshot,
  type OfflineSnapshot,
} from './store';

const stamp = new Intl.DateTimeFormat('es-AR', {
  dateStyle: 'long',
  timeStyle: 'short',
});
const statusLabels: Record<string, string> = {
  UNFILLED: 'Sin asignar',
  REMOVED: 'Eliminada',
  AWAY: 'Fuera de casa',
};

/** Descarga, consulta y borrado de la lectura sin conexión (F8.2). */
export function OfflinePage() {
  const { state } = useSession();
  const online = useOnline();
  // Sin conexión el token puede no renovarse: alcanza con la sesión guardada.
  // Mientras la sesión carga no hay titular decidido; la purga la hace SessionProvider.
  const pending = state.status === 'loading';
  const owner = pending
    ? null
    : state.status === 'signed-in'
      ? state.userId
      : storedUserId();
  const [snapshot, setSnapshot] = useState<OfflineSnapshot | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    if (!owner) return;
    void loadSnapshot(owner).then((found) => {
      if (!active) return;
      setSnapshot(found);
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [owner]);

  const download = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      const fresh = await unwrap(api.GET('/api/v1/me/offline'));
      await saveSnapshot(fresh);
      setSnapshot(fresh);
      setMessage({
        tone: 'success',
        text: 'Listo: podés consultar este menú sin conexión en este dispositivo.',
      });
    } catch (error) {
      setMessage({
        tone: 'error',
        text: isApiError(error, 'NO_ACTIVE_PLAN')
          ? 'Activá un menú para descargarlo.'
          : error instanceof Error
            ? error.message
            : 'No pudimos descargar el menú.',
      });
    } finally {
      setBusy(false);
    }
  }, []);
  const remove = async () => {
    await purgeOffline();
    setSnapshot(null);
    setMessage({ tone: 'success', text: 'Borramos la descarga.' });
  };

  if (pending)
    return (
      <main id="contenido" className="page">
        <h1>Sin conexión</h1>
        <Status>Cargando tu sesión…</Status>
      </main>
    );
  if (!owner)
    return (
      <main id="contenido" className="page">
        <h1>Sin conexión</h1>
        <Status>Ingresá con tu cuenta para ver tu menú descargado.</Status>
        <Link className="back" to="/ingresar">
          Ingresar
        </Link>
      </main>
    );
  const canDownload = online && state.status === 'signed-in';
  return (
    <main id="contenido" className="page">
      <h1>Sin conexión</h1>
      {!online && (
        <Status>
          <WifiOff size={16} aria-hidden /> Estás sin conexión. Esto es lo
          último que descargaste; no se puede editar hasta reconectar.
        </Status>
      )}
      <section className="card stack" aria-labelledby="descarga">
        <h2 id="descarga">Tu descarga</h2>
        <p className="hint">
          Guarda en este dispositivo el menú activo, la lista de compras y sus
          recetas, sólo para leer. Se borra al cerrar sesión.
        </p>
        <div className="actions">
          <Button
            disabled={!canDownload || busy}
            onClick={() => void download()}
          >
            <CloudDownload size={18} aria-hidden />{' '}
            {snapshot
              ? 'Actualizar descarga'
              : 'Descargar para usar sin conexión'}
          </Button>
          {snapshot && (
            <Button variant="secondary" onClick={() => void remove()}>
              <Trash2 size={18} aria-hidden /> Borrar descarga
            </Button>
          )}
        </div>
        {!canDownload && (
          <p className="hint">
            Para descargar o actualizar necesitás conexión.
          </p>
        )}
        {busy && <Status>Descargando…</Status>}
        {message && <Status tone={message.tone}>{message.text}</Status>}
      </section>
      {!loaded && <Status>Buscando tu descarga…</Status>}
      {loaded && !snapshot && (
        <Status>Todavía no descargaste tu menú en este dispositivo.</Status>
      )}
      {snapshot && <SnapshotView snapshot={snapshot} />}
    </main>
  );
}

function SnapshotView({ snapshot }: { snapshot: OfflineSnapshot }) {
  const days = new Map<string, OfflineSnapshot['plan']['items']>();
  for (const item of snapshot.plan.items)
    days.set(item.date, [...(days.get(item.date) ?? []), item]);
  const expired = isExpired(snapshot);
  return (
    <>
      <p className="lead">
        Descargado el {stamp.format(new Date(snapshot.downloadedAt))}.
      </p>
      <Status tone={expired ? 'error' : 'info'}>
        {expired
          ? `Esta descarga tiene más de ${OFFLINE_MAX_AGE_DAYS} días y venció. Con conexión, actualizala antes de usarla.`
          : 'Sin conexión no verificamos cambios: si modificaste alergias, restricciones o el menú después de descargar, revisalo al reconectar.'}
      </Status>
      {snapshot.plan.restrictionsOutdated && (
        <Status tone="error">
          Tus restricciones cambiaron después de crear este menú. Revisalo con
          conexión antes de cocinar.
        </Status>
      )}
      <section className="stack" aria-labelledby="offline-menu">
        <h2 id="offline-menu">Menú</h2>
        <ul className="plan-days">
          {[...days].map(([date, items]) => (
            <li key={date} className="card stack">
              <h3>
                {formatDate(date, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
              </h3>
              <ul className="plan-slots">
                {items.map((item) => (
                  <li key={item.slot}>
                    <span className="eyebrow">{slotLabels[item.slot]}</span>
                    {item.status === 'PLANNED' && item.title ? (
                      <a href={'#receta-' + item.versionId}>
                        {item.title}
                        {item.compatible === false && ' (incompatible)'}
                      </a>
                    ) : (
                      <span className="hint">{statusLabels[item.status]}</span>
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </section>
      <section className="stack" aria-labelledby="offline-shopping">
        <h2 id="offline-shopping">Compras</h2>
        <p className="hint">{snapshot.shopping.subtitle}</p>
        {snapshot.shopping.sections.map((section) => (
          <section
            key={section.category}
            className="card stack"
            aria-labelledby={'offline-' + section.category}
          >
            <h3 id={'offline-' + section.category}>{section.label}</h3>
            <ul className="shopping-list">
              {section.rows.map((row) => (
                <li
                  key={[row.ingredientId, row.unit, row.state, row.week].join(
                    '|',
                  )}
                  className={
                    Number(row.pending) === 0 ? 'shopping-done' : undefined
                  }
                >
                  <span>
                    <strong>{row.name}</strong>
                    {row.week !== null && row.perishable && (
                      <small> · semana {row.week + 1}</small>
                    )}
                  </span>
                  <span className="quantity">
                    {Number(row.pending) === 0
                      ? 'Comprado'
                      : `Faltan ${row.pendingText} de ${row.requiredText}`}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
      <section className="stack" aria-labelledby="offline-recipes">
        <h2 id="offline-recipes">Recetas</h2>
        {snapshot.recipes.map((recipe) => (
          <details
            key={recipe.versionId}
            id={'receta-' + recipe.versionId}
            className="card"
          >
            <summary>
              <strong>{recipe.title}</strong>{' '}
              <small className="hint">· {recipe.servings} porciones</small>
            </summary>
            <ul className="ingredient-list">
              {recipe.lines.map((line, index) => (
                <li key={index}>
                  {line.name}: {formatQuantity(line.quantity, line.unit)}
                  {line.state === 'COOKED' && ' (cocido)'}
                </li>
              ))}
            </ul>
            <ol className="step-list">
              {recipe.steps.map((step, index) => (
                <li key={index}>{step}</li>
              ))}
            </ol>
          </details>
        ))}
      </section>
    </>
  );
}
