import { useId, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeftRight, RefreshCw, Undo2, Utensils, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import { labelOf, useRecipeGroups } from '@/features/catalog/queries';
import {
  formatDecimal,
  formatQuantity,
  unitLabels,
  type Unit,
} from '@/features/recipes/model';
import {
  formatDate,
  gapLabels,
  incompatibleLabels,
  itemState,
  nutrientLabels,
  percent,
  slotLabels,
} from './model';
import {
  useAlternatives,
  usePlanItem,
  type Plan,
  type PlanItem,
} from './queries';

export interface MealActions {
  patch: (
    item: PlanItem,
    body: {
      servings?: number;
      status?: 'PLANNED' | 'REMOVED' | 'AWAY';
      recipeVersionId?: string;
    },
  ) => void;
  swap: (a: PlanItem, b: PlanItem) => void;
  pending: boolean;
}

function Why({ item }: { item: PlanItem }) {
  const score = item.score;
  if (!score) return null;
  return (
    <details className="why">
      <summary>Por qué esta receta</summary>
      <ul>
        <li>Gustos y variedad: {percent(score.taste)}</li>
        {score.nutrition !== null && (
          <li>Nutrición: {percent(score.nutrition)}</li>
        )}
        <li>
          Compras (ingredientes repetidos en la semana):{' '}
          {percent(score.shopping)}
        </li>
        {Object.entries(score.deviations).map(([nutrient, value]) => {
          const [label, unit] = nutrientLabels[nutrient] ?? [nutrient, ''];
          return (
            <li key={nutrient}>
              {label}:{' '}
              {value === null || value === undefined
                ? 'aporte desconocido'
                : (value.startsWith('-') ? '' : '+') +
                  formatDecimal(value, 1) +
                  ' ' +
                  unit +
                  ' respecto de tu objetivo por porción'}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/** Cantidades de la comida escaladas a sus porciones (se piden al abrir). */
function Quantities({ plan, item }: { plan: Plan; item: PlanItem }) {
  const [open, setOpen] = useState(false);
  const detail = usePlanItem(plan.id, item.id, open);
  return (
    <details className="why" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Ver cantidades para {item.servings} porciones</summary>
      {detail.isPending && open && <p className="hint">Cargando…</p>}
      {detail.isError && (
        <p className="incomplete">No pudimos cargar las cantidades.</p>
      )}
      {detail.data && (
        <ul>
          {detail.data.lines.map((l, i) => (
            <li key={i}>
              {l.name}:{' '}
              {l.unit in unitLabels
                ? formatQuantity(l.quantity, l.unit as Unit)
                : l.quantity}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

function Alternatives({
  plan,
  item,
  actions,
  onDone,
}: {
  plan: Plan;
  item: PlanItem;
  actions: MealActions;
  onDone: () => void;
}) {
  const alternatives = useAlternatives(plan.id, item.id, true);
  const groups = useRecipeGroups();
  if (alternatives.isPending)
    return <p className="hint">Buscando alternativas compatibles…</p>;
  if (alternatives.isError)
    return <p className="incomplete">No pudimos buscar alternativas.</p>;
  if (alternatives.data.length === 0)
    return (
      <p className="hint">
        No hay otras recetas compatibles disponibles para este turno.
      </p>
    );
  return (
    <ul className="alternatives" aria-label="Alternativas compatibles">
      {alternatives.data.map((a) => (
        <li key={a.versionId}>
          <span>
            {a.title}
            <small className="hint"> · {labelOf(groups.data, a.group)}</small>
          </span>
          <Button
            variant="secondary"
            disabled={actions.pending}
            aria-label={'Elegir ' + a.title}
            onClick={() => {
              actions.patch(item, { recipeVersionId: a.versionId });
              onDone();
            }}
          >
            Elegir
          </Button>
        </li>
      ))}
    </ul>
  );
}

export function MealCard({
  plan,
  item,
  actions,
  editable,
}: {
  plan: Plan;
  item: PlanItem;
  actions: MealActions;
  editable: boolean;
}) {
  const groups = useRecipeGroups();
  const [replacing, setReplacing] = useState(false);
  const ids = { servings: useId(), move: useId() };
  const state = itemState(item);
  const label =
    slotLabels[item.slot] +
    ' del ' +
    formatDate(item.date, { weekday: 'long', day: 'numeric' });
  const hasRecipe = item.recipe !== null;
  return (
    <li className={'meal meal-' + state.tone}>
      <span className="eyebrow">
        {slotLabels[item.slot]}
        {state.tone !== 'ok' && ' · ' + state.label}
      </span>
      {item.recipe ? (
        <>
          <Link
            className={item.status === 'PLANNED' ? undefined : 'struck'}
            to={'/app/recetas/' + item.recipe.recipeId}
          >
            {item.recipe.title}
          </Link>
          <small className="hint">
            {labelOf(groups.data, item.recipe.group)} · {item.servings}{' '}
            porciones{item.manual && ' · elegida por vos'}
          </small>
        </>
      ) : (
        item.status === 'UNFILLED' && (
          <span className="incomplete">
            Sin asignar: {gapLabels[item.reason ?? ''] ?? 'sin receta.'}
          </span>
        )
      )}
      {item.status === 'PLANNED' && item.compatible === false && (
        <Status tone="error">
          Esta receta{' '}
          {item.incompatibleReasons
            .map((r) => incompatibleLabels[r])
            .join(' y ')}
          . Reemplazala o quitala.
        </Status>
      )}
      {item.status === 'PLANNED' && <Why item={item} />}
      {hasRecipe && item.servings !== null && (
        <Quantities plan={plan} item={item} />
      )}
      {editable && (
        <div className="meal-actions">
          {hasRecipe && item.status === 'PLANNED' && (
            <span className="inline-field">
              <label htmlFor={ids.servings}>Porciones</label>
              <select
                id={ids.servings}
                value={item.servings ?? plan.people}
                disabled={actions.pending}
                onChange={(e) =>
                  actions.patch(item, { servings: Number(e.target.value) })
                }
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </span>
          )}
          <Button
            variant="secondary"
            aria-expanded={replacing}
            aria-label={
              (hasRecipe ? 'Reemplazar ' : 'Elegir receta para ') + label
            }
            onClick={() => setReplacing((v) => !v)}
          >
            <RefreshCw size={16} aria-hidden />
            {hasRecipe ? 'Reemplazar' : 'Elegir receta'}
          </Button>
          {item.status !== 'AWAY' && (
            <Button
              variant="secondary"
              disabled={actions.pending}
              aria-label={'Comer afuera: ' + label}
              onClick={() => actions.patch(item, { status: 'AWAY' })}
            >
              <Utensils size={16} aria-hidden /> Comer afuera
            </Button>
          )}
          {item.status === 'PLANNED' && (
            <Button
              variant="secondary"
              disabled={actions.pending}
              aria-label={'Eliminar ' + label}
              onClick={() => actions.patch(item, { status: 'REMOVED' })}
            >
              <X size={16} aria-hidden /> Eliminar
            </Button>
          )}
          {hasRecipe &&
            (item.status === 'AWAY' || item.status === 'REMOVED') && (
              <Button
                variant="secondary"
                disabled={actions.pending}
                aria-label={'Restaurar ' + label}
                onClick={() => actions.patch(item, { status: 'PLANNED' })}
              >
                <Undo2 size={16} aria-hidden /> Restaurar
              </Button>
            )}
          <span className="inline-field">
            <label htmlFor={ids.move}>
              <ArrowLeftRight size={14} aria-hidden /> Mover a
            </label>
            <select
              id={ids.move}
              value=""
              disabled={actions.pending}
              onChange={(e) => {
                const target = plan.items.find((i) => i.id === e.target.value);
                if (target) actions.swap(item, target);
              }}
            >
              <option value="">Elegí un turno</option>
              {plan.items
                .filter((i) => i.id !== item.id)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {formatDate(i.date, { weekday: 'short', day: 'numeric' })} ·{' '}
                    {slotLabels[i.slot]}
                    {i.recipe
                      ? ' (intercambia con ' + i.recipe.title + ')'
                      : ''}
                  </option>
                ))}
            </select>
          </span>
        </div>
      )}
      {editable && replacing && (
        <Alternatives
          plan={plan}
          item={item}
          actions={actions}
          onDone={() => setReplacing(false)}
        />
      )}
    </li>
  );
}
