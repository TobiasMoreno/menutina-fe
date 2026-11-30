import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ClipboardCopy, FileDown, Share2 } from 'lucide-react';
import { isApiError } from '@/api/client';
import { Button, buttonVariants } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import { useActivePlan } from '@/features/planning/queries';
import { formatDate } from '@/features/planning/model';
import {
  fetchShoppingPdf,
  fetchShoppingText,
  useSetPurchases,
  useShoppingList,
  type ShoppingQuery,
  type ShoppingRow,
} from './queries';

const shortDate = { day: 'numeric', month: 'short' } as const;
const unitNames = { G: 'g', ML: 'ml', UNIT: 'unidades' } as const;

export function ShoppingPage() {
  const active = useActivePlan();
  return (
    <main id="contenido" className="page">
      <h1>Compras</h1>
      {active.isPending && <Status>Cargando tu menú activo…</Status>}
      {active.isError && (
        <Status tone="error">No pudimos cargar tu menú activo.</Status>
      )}
      {active.isSuccess && active.data === null && (
        <section className="card stack">
          <h2>Todavía no hay lista</h2>
          <p className="hint">
            La lista de compras se arma con tu menú activo. Generá y activá un
            menú para verla.
          </p>
          <Link className={buttonVariants()} to="/app/menu">
            Ir al menú
          </Link>
        </section>
      )}
      {active.data && (
        <ShoppingView key={active.data.id} planId={active.data.id} />
      )}
    </main>
  );
}

function ShoppingView({ planId }: { planId: string }) {
  const [query, setQuery] = useState<ShoppingQuery>({
    period: 'week',
    week: 0,
    show: 'pending',
  });
  const list = useShoppingList(planId, query);
  const purchases = useSetPurchases(planId);
  const [shareStatus, setShareStatus] = useState<string | null>(null);
  const [fallback, setFallback] = useState<string | null>(null);
  const showId = useId();
  const data = list.data;
  const changeView = (next: ShoppingQuery) => {
    setFallback(null);
    setShareStatus(null);
    setQuery(next);
  };

  const copy = async () => {
    setShareStatus(null);
    try {
      const text = await fetchShoppingText(planId, query);
      try {
        await navigator.clipboard.writeText(text);
        setFallback(null);
        setShareStatus('Copiamos la lista. Pegala en WhatsApp.');
      } catch {
        // Sin permiso de portapapeles: se muestra para copiar a mano.
        setFallback(text);
      }
    } catch {
      setShareStatus('No pudimos preparar el texto.');
    }
  };
  const share = async () => {
    try {
      const text = await fetchShoppingText(planId, query);
      await navigator.share({ title: 'Lista de compras', text });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError'))
        setShareStatus('No pudimos compartir la lista.');
    }
  };
  const download = async () => {
    setShareStatus(null);
    try {
      const blob = await fetchShoppingPdf(planId, query);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'lista-de-compras.pdf';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setShareStatus('No pudimos generar el PDF.');
    }
  };
  const mark = (row: ShoppingRow, purchased: string) =>
    purchases.mutate({
      expectedRevision: data?.planRevision,
      entries: [
        {
          ingredientId: row.ingredientId,
          unit: row.unit,
          state: row.state,
          // Una fila consolidada (sin semana) reparte lo comprado entre sus semanas.
          week: row.week,
          month: data?.month ?? undefined,
          expectedPurchased: row.purchased,
          purchased,
        },
      ],
    });

  return (
    <>
      <div className="view-bar">
        <div className="tabs" role="group" aria-label="Período de la lista">
          {data?.weeks.map((w) => (
            <button
              key={w.index}
              type="button"
              className="tab"
              aria-pressed={query.period === 'week' && query.week === w.index}
              onClick={() =>
                changeView({
                  ...query,
                  period: 'week',
                  week: w.index,
                  category: undefined,
                })
              }
            >
              Semana {w.index + 1}
              <span className="sr-only">
                {' '}
                del {formatDate(w.from, shortDate)} al{' '}
                {formatDate(w.to, shortDate)}
              </span>
            </button>
          ))}
          {data?.months?.map((month) => (
            <button
              type="button"
              key={month}
              className="tab"
              aria-pressed={query.period === 'month' && query.month === month}
              onClick={() =>
                changeView({
                  ...query,
                  period: 'month',
                  month,
                  category: undefined,
                })
              }
            >
              {formatDate(month + '-01', { month: 'long', year: 'numeric' })}
            </button>
          ))}
          <button
            type="button"
            className="tab"
            aria-pressed={query.period === 'plan'}
            onClick={() =>
              changeView({ ...query, period: 'plan', category: undefined })
            }
          >
            Todo el menú
          </button>
        </div>
        <div className="inline-field">
          <label htmlFor={showId + '-category'}>Rubro</label>
          <select
            id={showId + '-category'}
            value={query.category ?? ''}
            onChange={(e) =>
              changeView({ ...query, category: e.target.value || undefined })
            }
          >
            <option value="">Todos los rubros</option>
            {data?.categories?.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <label className="inline-field" htmlFor={showId}>
          <input
            id={showId}
            type="checkbox"
            checked={query.show === 'all'}
            onChange={(e) =>
              changeView({
                ...query,
                show: e.target.checked ? 'all' : 'pending',
              })
            }
          />
          Mostrar lo ya comprado
        </label>
      </div>
      {list.isPending && <Status>Armando tu lista…</Status>}
      {list.isPlaceholderData && (
        <p className="sr-only" role="status">
          Actualizando la lista…
        </p>
      )}
      {list.isError && (
        <Status tone="error">No pudimos cargar la lista de compras.</Status>
      )}
      {data && (
        <>
          <p className="lead">{data.subtitle}</p>
          {data.period !== 'week' && (
            <p className="hint">
              Los perecederos se listan por semana para comprarlos frescos. La
              clasificación es orientativa: revisá el vencimiento de cada
              producto.
            </p>
          )}
          <div className="actions">
            <Button
              variant="secondary"
              disabled={list.isPlaceholderData || purchases.isPending}
              onClick={() => void copy()}
            >
              <ClipboardCopy size={18} aria-hidden /> Copiar para WhatsApp
            </Button>
            {'share' in navigator && (
              <Button
                variant="secondary"
                disabled={list.isPlaceholderData || purchases.isPending}
                onClick={() => void share()}
              >
                <Share2 size={18} aria-hidden /> Compartir
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={list.isPlaceholderData || purchases.isPending}
              onClick={() => void download()}
            >
              <FileDown size={18} aria-hidden /> Descargar PDF
            </Button>
          </div>
          {shareStatus && <Status>{shareStatus}</Status>}
          {fallback && (
            <div className="field">
              <label htmlFor={showId + '-text'}>
                Copiá el texto de la lista
              </label>
              <textarea
                id={showId + '-text'}
                readOnly
                rows={8}
                value={fallback}
                onFocus={(e) => e.currentTarget.select()}
              />
            </div>
          )}
          {purchases.isError && (
            <Status tone="error">
              {isApiError(purchases.error)
                ? purchases.error.message
                : 'No pudimos guardar lo comprado.'}
            </Status>
          )}
          {data.sections.length === 0 ? (
            <Status tone="success">
              {query.show === 'pending'
                ? 'No queda nada por comprar en este período.'
                : 'Este período no tiene compras.'}
            </Status>
          ) : (
            data.sections.map((section) => (
              <section
                key={section.category}
                className="card stack"
                aria-labelledby={'rubro-' + section.category}
              >
                <h2 id={'rubro-' + section.category}>{section.label}</h2>
                <ul className="shopping-list">
                  {section.rows.map((row) => (
                    <ShoppingItem
                      key={[
                        data.period,
                        data.month,
                        row.ingredientId,
                        row.unit,
                        row.state,
                        row.week,
                      ].join('|')}
                      row={row}
                      period={data.period}
                      show={data.show}
                      pending={purchases.isPending || list.isPlaceholderData}
                      onMark={mark}
                    />
                  ))}
                </ul>
              </section>
            ))
          )}
        </>
      )}
    </>
  );
}

function ShoppingItem({
  row,
  period,
  show,
  pending,
  onMark,
}: {
  row: ShoppingRow;
  period: ShoppingQuery['period'];
  show: ShoppingQuery['show'];
  pending: boolean;
  onMark: (row: ShoppingRow, purchased: string) => void;
}) {
  const id = useId();
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState(row.purchased);
  // Abrir o cerrar el formulario reemplaza el control enfocado: el foco lo acompaña.
  const input = useRef<HTMLInputElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const restore = useRef(false);
  useEffect(() => {
    if (editing) input.current?.focus();
    else if (restore.current) toggle.current?.focus();
    restore.current = false;
  }, [editing]);
  const close = () => {
    restore.current = true;
    setEditing(false);
  };
  const done = Number(row.pending) === 0;
  const increased = Number(row.purchased) > 0 && !done;
  const notes = [
    period !== 'week' && row.week !== null && row.perishable
      ? 'semana ' + (row.week + 1)
      : null,
    row.state === 'COOKED' ? 'cocido' : null,
    row.ediblePortionOnly ? 'porción comestible, sumá desperdicio' : null,
  ].filter(Boolean);
  return (
    <li className={done ? 'shopping-done' : undefined}>
      <label className="shopping-check" htmlFor={id}>
        <input
          id={id}
          type="checkbox"
          checked={done}
          disabled={pending}
          onChange={(e) => onMark(row, e.target.checked ? row.required : '0')}
        />
        <span>
          <strong>{row.name}</strong>
          {notes.length > 0 && <small> · {notes.join(' · ')}</small>}
        </span>
      </label>
      <span className="quantity">
        {show === 'all' ? row.requiredText : row.pendingText}
      </span>
      {increased && (
        <small className="hint shopping-note" role="status">
          Ya compraste {row.purchasedText}; faltan {row.pendingText} de{' '}
          {row.requiredText}.
        </small>
      )}
      {done && row.purchased !== row.required && (
        <small className="hint shopping-note">
          Ya compraste {row.purchasedText}.
        </small>
      )}
      <div className="shopping-edit">
        {editing ? (
          <form
            className="inline-field"
            onSubmit={(e) => {
              e.preventDefault();
              onMark(row, amount.replace(',', '.'));
              close();
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close();
            }}
          >
            <label htmlFor={id + '-q'}>Compré ({unitNames[row.unit]})</label>
            <input
              ref={input}
              id={id + '-q'}
              inputMode="decimal"
              required
              value={amount}
              pattern="\d{1,10}([.,]\d{1,6})?"
              onChange={(e) => setAmount(e.target.value)}
            />
            <Button type="submit" variant="secondary" disabled={pending}>
              Guardar
            </Button>
          </form>
        ) : (
          <button
            ref={toggle}
            type="button"
            className="link-button"
            onClick={() => {
              setAmount(row.purchased.replace('.', ','));
              setEditing(true);
            }}
          >
            Compré otra cantidad
            <span className="sr-only"> de {row.name}</span>
          </button>
        )}
      </div>
    </li>
  );
}
