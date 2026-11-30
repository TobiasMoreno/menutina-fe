import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Copy,
  Sparkles,
} from 'lucide-react';
import { isApiError } from '@/api/client';
import { Button, buttonVariants } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import { usePreferences } from '@/features/preferences/queries';
import { MealCard, type MealActions } from './meal-card';
import {
  dayTotalText,
  exclusionLabels,
  formatDate,
  localToday,
  planStatusLabels,
  slotLabels,
} from './model';
import {
  useActivatePlan,
  useActivePlan,
  useDuplicatePlan,
  useGeneratePlan,
  usePatchItem,
  usePlan,
  usePlans,
  useSwapItems,
  type Plan,
  type PlanItem,
} from './queries';

const longDate = { weekday: 'long', day: 'numeric', month: 'long' } as const;
const shortDate = { day: 'numeric', month: 'long' } as const;
type PlanLike = Pick<
  Plan,
  'id' | 'startDate' | 'days' | 'status' | 'filledCount' | 'unfilledCount'
>;

function errorText(error: unknown, fallback: string) {
  if (isApiError(error, 'REVISION_CONFLICT'))
    return 'Tus preferencias cambiaron. Recargá la página antes de continuar.';
  return isApiError(error) ? error.message : fallback;
}
/** Misma solicitud, misma clave: un reintento no duplica el plan. */
function useIdempotencyKey() {
  const ref = useRef({ body: '', value: '' });
  return (body: unknown) => {
    const serialized = JSON.stringify(body);
    if (ref.current.body !== serialized)
      ref.current = { body: serialized, value: crypto.randomUUID() };
    return ref.current.value;
  };
}

function PlanLink({ plan }: { plan: PlanLike }) {
  return (
    <Link className="row-link" to={'/app/menu/' + plan.id}>
      <CalendarDays size={20} aria-hidden />
      <span>
        <strong>
          Desde el {formatDate(plan.startDate, shortDate)} · {plan.days} días
        </strong>
        <small>
          {planStatusLabels[plan.status]} · {plan.filledCount} comidas
          {plan.unfilledCount > 0 && ` · ${plan.unfilledCount} sin asignar`}
        </small>
      </span>
      <ChevronRight size={18} aria-hidden />
    </Link>
  );
}
function PlanList({ title, plans }: { title: string; plans?: PlanLike[] }) {
  if (!plans?.length) return null;
  return (
    <section className="stack">
      <h2 className="subheading">{title}</h2>
      <ul className="link-list">
        {plans.map((p) => (
          <li key={p.id}>
            <PlanLink plan={p} />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function MenuPage() {
  const preferences = usePreferences();
  const active = useActivePlan();
  const proposals = usePlans('PROPOSED');
  const archived = usePlans('ARCHIVED');
  return (
    <main id="contenido" className="page">
      <h1>Menú</h1>
      {active.data && (
        <section className="card stack" aria-labelledby="activo">
          <h2 id="activo">Tu menú activo</h2>
          {active.data.counts.incompatible > 0 && (
            <Status tone="error">
              {active.data.counts.incompatible === 1
                ? 'Una comida ya no es compatible'
                : `${active.data.counts.incompatible} comidas ya no son compatibles`}{' '}
              con tus restricciones. Reemplazalas.
            </Status>
          )}
          <ul className="link-list">
            <li>
              <PlanLink plan={active.data} />
            </li>
          </ul>
        </section>
      )}
      {preferences.isPending && <Status>Cargando tus preferencias…</Status>}
      {preferences.isError && (
        <Status tone="error">No pudimos cargar tus preferencias.</Status>
      )}
      {preferences.isSuccess && preferences.data === null && (
        <section className="card stack">
          <h2>Primero configurá tu hogar</h2>
          <p className="hint">
            Necesitamos saber cuántas personas comen y sus restricciones.
          </p>
          <Link className={buttonVariants()} to="/app/onboarding">
            Configurar
          </Link>
        </section>
      )}
      {preferences.data && (
        <GenerateForm
          revision={preferences.data.revision}
          people={preferences.data.people}
        />
      )}
      <PlanList title="Propuestas" plans={proposals.data?.items} />
      <PlanList title="Historial" plans={archived.data?.items} />
    </main>
  );
}

function GenerateForm({
  revision,
  people,
}: {
  revision: number;
  people: number;
}) {
  const generate = useGeneratePlan();
  const navigate = useNavigate();
  const keyFor = useIdempotencyKey();
  const ids = { date: useId(), people: useId() };
  const [startDate, setStartDate] = useState(localToday());
  const [days, setDays] = useState<7 | 14 | 30>(7);
  const [count, setCount] = useState(people);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const body = {
      startDate,
      days,
      people: count,
      preferencesRevision: revision,
    };
    generate.mutate(
      { key: keyFor(body), body },
      { onSuccess: (plan) => void navigate('/app/menu/' + plan.id) },
    );
  };
  return (
    <form className="card stack" onSubmit={submit} aria-labelledby="generar">
      <h2 id="generar">Generar un menú</h2>
      <p className="hint">
        Almuerzos y cenas con recetas que cumplen tus restricciones. Si no
        alcanzan, te mostramos los turnos sin asignar: nunca relajamos alergias
        ni lo que no comés.
      </p>
      <div className="grid-2">
        <div className="field">
          <label htmlFor={ids.date}>Empieza el</label>
          <input
            id={ids.date}
            type="date"
            value={startDate}
            min={localToday()}
            required
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor={ids.people}>Porciones por comida</label>
          <input
            id={ids.people}
            type="number"
            min={1}
            max={12}
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
          />
        </div>
      </div>
      <fieldset className="stack">
        <legend>Duración</legend>
        <div className="choice-grid">
          {([7, 14, 30] as const).map((d) => (
            <label key={d} className="choice">
              <input
                type="radio"
                name="days"
                checked={days === d}
                onChange={() => setDays(d)}
              />
              <span>
                {d} días · {d * 2} comidas
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {generate.isError && (
        <Status tone="error">
          {errorText(generate.error, 'No pudimos generar el menú.')}
        </Status>
      )}
      <div>
        <button
          type="submit"
          className="button button-primary"
          disabled={generate.isPending}
        >
          <Sparkles size={18} aria-hidden />
          {generate.isPending ? 'Generando…' : 'Generar menú'}
        </button>
      </div>
    </form>
  );
}

function Exclusions({ plan }: { plan: Plan }) {
  const entries = Object.entries(plan.exclusions.reasons).filter(
    ([, n]) => (n ?? 0) > 0,
  );
  return (
    <div className="status status-error" role="note">
      <CircleAlert size={18} aria-hidden />
      <div className="stack">
        <span>
          Quedaron {plan.counts.unfilled} turnos sin asignar. De{' '}
          {plan.exclusions.candidates} recetas disponibles,{' '}
          {plan.exclusions.eligible} cumplen tus restricciones.
        </span>
        {entries.length > 0 && (
          <ul className="missing-list">
            {entries.map(([reason, n]) => (
              <li key={reason}>
                {n} {n === 1 ? 'receta' : 'recetas'}{' '}
                {exclusionLabels[reason]?.[n === 1 ? 0 : 1] ?? reason}
              </li>
            ))}
          </ul>
        )}
        <span>
          Podés elegir recetas a mano, sumar recetas propias o{' '}
          <Link to="/app/perfil/preferencias">revisar tus preferencias</Link>.
        </span>
      </div>
    </div>
  );
}

/** Confirmación explícita: reemplazo del activo y activación de un parcial. */
function ActivatePanel({ plan }: { plan: Plan }) {
  const active = useActivePlan();
  const activate = useActivatePlan(plan.id);
  const [confirmPartial, setConfirmPartial] = useState(false);
  const partialId = useId();
  if (active.isPending) return null;
  const current = active.data ?? null;
  const planned = plan.counts.planned - plan.counts.incompatible;
  return (
    <section className="card stack" aria-labelledby="activar">
      <h2 id="activar">Activar este menú</h2>
      {current && (
        <p className="hint">
          Reemplaza tu menú activo desde el{' '}
          {formatDate(current.startDate, shortDate)}, que pasa al historial.
        </p>
      )}
      {plan.counts.incompatible > 0 && (
        <Status tone="error">
          Reemplazá o quitá las comidas incompatibles antes de activar.
        </Status>
      )}
      {planned === 0 && (
        <Status tone="error">Un menú sin comidas no se puede activar.</Status>
      )}
      {plan.counts.unfilled > 0 && (
        <label className="choice" htmlFor={partialId}>
          <input
            id={partialId}
            type="checkbox"
            checked={confirmPartial}
            onChange={(e) => setConfirmPartial(e.target.checked)}
          />
          <span>
            Lo activo igual con {plan.counts.unfilled} turnos sin asignar.
          </span>
        </label>
      )}
      {activate.isError && (
        <Status tone="error">
          {isApiError(activate.error, 'ACTIVE_PLAN_CHANGED')
            ? 'Tu menú activo cambió en otra sesión. Revisalo antes de reemplazarlo.'
            : errorText(activate.error, 'No pudimos activar el menú.')}
        </Status>
      )}
      <div>
        <Button
          disabled={
            activate.isPending ||
            planned === 0 ||
            plan.counts.incompatible > 0 ||
            (plan.counts.unfilled > 0 && !confirmPartial)
          }
          onClick={() =>
            activate.mutate(
              { expectedActivePlanId: current?.id ?? null, confirmPartial },
              { onSettled: () => void active.refetch() },
            )
          }
        >
          {current ? 'Reemplazar y activar' : 'Activar menú'}
        </Button>
      </div>
    </section>
  );
}

function DuplicatePanel({ plan }: { plan: Plan }) {
  const preferences = usePreferences();
  const duplicate = useDuplicatePlan(plan.id);
  const navigate = useNavigate();
  const keyFor = useIdempotencyKey();
  const [startDate, setStartDate] = useState(localToday());
  const id = useId();
  if (!preferences.data) return null;
  const revision = preferences.data.revision;
  return (
    <details className="card">
      <summary className="summary-heading">
        <Copy size={18} aria-hidden /> Duplicar este menú
      </summary>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const body = { startDate, preferencesRevision: revision };
          duplicate.mutate(
            { key: keyFor(body), body },
            { onSuccess: (copy) => void navigate('/app/menu/' + copy.id) },
          );
        }}
      >
        <p className="hint">
          Crea una propuesta nueva e independiente. Las comidas que ya no
          cumplan tus restricciones quedan sin asignar.
        </p>
        <div className="field">
          <label htmlFor={id}>Desde el</label>
          <input
            id={id}
            type="date"
            value={startDate}
            min={localToday()}
            required
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>
        {duplicate.isError && (
          <Status tone="error">
            {errorText(duplicate.error, 'No pudimos duplicar el menú.')}
          </Status>
        )}
        <div>
          <button
            type="submit"
            className="button button-secondary"
            disabled={duplicate.isPending}
          >
            Duplicar
          </button>
        </div>
      </form>
    </details>
  );
}

type View = 'day' | 'week' | 'month';
const views: { value: View; label: string }[] = [
  { value: 'day', label: 'Día' },
  { value: 'week', label: 'Semana' },
  { value: 'month', label: 'Mes' },
];

export function PlanPage() {
  const { id = '' } = useParams();
  const plan = usePlan(id);
  const patch = usePatchItem(id);
  const swap = useSwapItems(id);
  const [view, setView] = useState<View>('week');
  const [anchor, setAnchor] = useState(0);
  const data = plan.data;
  const days = useMemo(() => {
    const byDate = new Map<string, PlanItem[]>();
    for (const item of data?.items ?? [])
      byDate.set(item.date, [...(byDate.get(item.date) ?? []), item]);
    return [...byDate];
  }, [data]);
  if (plan.isPending)
    return (
      <main id="contenido" className="page">
        <Status>Cargando el menú…</Status>
      </main>
    );
  if (!data)
    return (
      <main id="contenido" className="page">
        <Link className="back" to="/app/menu">
          <ArrowLeft size={16} aria-hidden /> Menú
        </Link>
        <Status tone="error">
          {isApiError(plan.error, 'PLAN_NOT_FOUND')
            ? 'No encontramos este menú.'
            : 'No pudimos cargar el menú.'}
        </Status>
      </main>
    );
  const editable = data.status !== 'ARCHIVED';
  const actions: MealActions = {
    pending: patch.isPending || swap.isPending,
    patch: (item, body) =>
      patch.mutate({
        itemId: item.id,
        body: { expectedRevision: data.revision, ...body },
      }),
    swap: (a, b) =>
      swap.mutate({ expectedRevision: data.revision, itemIds: [a.id, b.id] }),
  };
  const editError = patch.error ?? swap.error;
  const conflict = isApiError(editError, 'PLAN_REVISION_CONFLICT');
  const size = view === 'day' ? 1 : 7;
  const pages = Math.max(1, Math.ceil(days.length / size));
  const page = Math.min(anchor, pages - 1);
  const visible = days.slice(page * size, page * size + size);
  const totals = new Map(data.dayTotals.map((t) => [t.date, t]));
  const first = visible[0]?.[0];
  const last = visible.at(-1)?.[0];
  const range = first
    ? formatDate(first, shortDate) +
      (last && last !== first ? ' al ' + formatDate(last, shortDate) : '')
    : '';
  return (
    <main id="contenido" className="page">
      <Link className="back" to="/app/menu">
        <ArrowLeft size={16} aria-hidden /> Menú
      </Link>
      <h1>
        {data.status === 'ACTIVE'
          ? 'Tu menú'
          : data.status === 'ARCHIVED'
            ? 'Menú archivado'
            : 'Propuesta de menú'}
      </h1>
      <p className="lead">
        {data.days} días desde el {formatDate(data.startDate, shortDate)} ·{' '}
        {data.counts.planned} comidas planificadas
        {data.counts.away > 0 && ` · ${data.counts.away} fuera de casa`}
        {data.counts.removed > 0 && ` · ${data.counts.removed} eliminadas`}.
      </p>
      {data.counts.incompatible > 0 && (
        <Status tone="error">
          Cambiaste tus restricciones:{' '}
          {data.counts.incompatible === 1
            ? 'una comida ya no es compatible'
            : `${data.counts.incompatible} comidas ya no son compatibles`}
          . Reemplazalas o quitalas.
        </Status>
      )}
      {data.status === 'PROPOSED' && data.counts.unfilled > 0 && (
        <Exclusions plan={data} />
      )}
      {editError && (
        <div className="stack">
          <Status tone="error">
            {conflict
              ? 'El menú cambió en otra sesión. Recargalo antes de volver a editar.'
              : errorText(editError, 'No pudimos guardar el cambio.')}
          </Status>
          {conflict && (
            <div>
              <Button
                variant="secondary"
                onClick={() => {
                  patch.reset();
                  swap.reset();
                  void plan.refetch();
                }}
              >
                Recargar
              </Button>
            </div>
          )}
        </div>
      )}
      {data.status === 'PROPOSED' && <ActivatePanel plan={data} />}
      <div className="view-bar">
        <div className="tabs" role="group" aria-label="Vista del calendario">
          {views.map((v) => (
            <button
              key={v.value}
              type="button"
              className="tab"
              aria-pressed={view === v.value}
              onClick={() => {
                setView(v.value);
                setAnchor(0);
              }}
            >
              {v.label}
            </button>
          ))}
        </div>
        {view !== 'month' && (
          <div className="pager">
            <button
              type="button"
              className="icon-button"
              aria-label={view === 'day' ? 'Día anterior' : 'Semana anterior'}
              disabled={page === 0}
              onClick={() => setAnchor(page - 1)}
            >
              <ChevronLeft size={18} aria-hidden />
            </button>
            <span aria-live="polite">{range}</span>
            <button
              type="button"
              className="icon-button"
              aria-label={view === 'day' ? 'Día siguiente' : 'Semana siguiente'}
              disabled={page >= pages - 1}
              onClick={() => setAnchor(page + 1)}
            >
              <ChevronRight size={18} aria-hidden />
            </button>
          </div>
        )}
      </div>
      {view === 'month' ? (
        <MonthGrid days={days} startDate={data.startDate} />
      ) : (
        <ol className="plan-days">
          {visible.map(([date, items]) => (
            <li key={date} className="card stack">
              <h2>{formatDate(date, longDate)}</h2>
              {dayTotalText(totals.get(date)) && (
                <p className="hint">{dayTotalText(totals.get(date))}</p>
              )}
              <ul className="plan-slots">
                {items.map((item) => (
                  <MealCard
                    key={item.id}
                    plan={data}
                    item={item}
                    actions={actions}
                    editable={editable}
                  />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
      <DuplicatePanel plan={data} />
      <p className="hint">
        Algoritmo {data.algorithmVersion} · semilla {data.seed}
        {data.sourcePlanId && ' · copia de otro menú'}.
      </p>
    </main>
  );
}

/**
 * Vista mensual: grilla de semanas en pantallas anchas y lista en móvil.
 * Cada celda lleva fecha y comidas como texto para lectores de pantalla.
 */
function MonthGrid({
  days,
  startDate,
}: {
  days: [string, PlanItem[]][];
  startDate: string;
}) {
  // Lunes = 0: celdas vacías para alinear el primer día con su columna.
  const offset = (new Date(startDate + 'T00:00:00Z').getUTCDay() + 6) % 7;
  const label = (item: PlanItem) =>
    item.status === 'PLANNED' && item.recipe
      ? item.recipe.title + (item.compatible === false ? ' (incompatible)' : '')
      : item.status === 'AWAY'
        ? 'Fuera de casa'
        : item.status === 'REMOVED'
          ? 'Eliminada'
          : 'Sin asignar';
  return (
    <ol className="month-grid" aria-label="Mes completo">
      {Array.from({ length: offset }, (_, i) => (
        <li key={'pad' + i} className="month-pad" aria-hidden />
      ))}
      {days.map(([date, items]) => (
        <li key={date} className="month-cell">
          <strong>
            {formatDate(date, { weekday: 'short', day: 'numeric' })}
          </strong>
          {items.map((item) => (
            <span
              key={item.id}
              className={
                item.status === 'PLANNED' && item.compatible !== false
                  ? undefined
                  : 'muted'
              }
            >
              {slotLabels[item.slot]}: {label(item)}
            </span>
          ))}
        </li>
      ))}
    </ol>
  );
}
