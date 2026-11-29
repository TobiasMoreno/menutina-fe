import { useDeferredValue, useId, useMemo, useState } from 'react';
import { useFormContext } from 'react-hook-form';
import { Minus, Plus, Search, X } from 'lucide-react';
import { Status } from '@/components/ui/status';
import {
  dietLabels,
  ingredientLabels,
  presetLabels,
  restrictionLabels,
  SLOTS_PER_WEEK,
  type Diet,
  type IngredientKind,
  type PreferencesForm,
  type Preset,
  type RestrictionKind,
} from './model';
import {
  useAllergens,
  useIngredientNames,
  useIngredientSearch,
  useRecipeGroups,
} from './queries';

/** Mensaje del refinamiento de un objeto o registro completo. */
function rootMessage(error: unknown): string | undefined {
  return error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof error.message === 'string'
    ? error.message
    : undefined;
}
function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="field-error" role="alert">
      {message}
    </p>
  ) : null;
}

export function HouseholdSection() {
  const { watch, setValue, formState } = useFormContext<PreferencesForm>();
  const people = watch('people');
  const diet = watch('diet');
  const peopleId = useId();
  const set = (n: number) =>
    setValue('people', Math.min(12, Math.max(1, n)), {
      shouldDirty: true,
      shouldValidate: true,
    });
  return (
    <div className="stack">
      <div className="field">
        <label htmlFor={peopleId}>¿Cuántas personas comen?</label>
        <p className="hint">Todas reciben la misma porción.</p>
        <div className="stepper-input">
          <button
            type="button"
            className="icon-button"
            aria-label="Una persona menos"
            onClick={() => set(people - 1)}
            disabled={people <= 1}
          >
            <Minus size={18} aria-hidden />
          </button>
          <input
            id={peopleId}
            type="number"
            inputMode="numeric"
            min={1}
            max={12}
            value={people}
            aria-describedby={peopleId + '-error'}
            onChange={(e) => set(Number(e.target.value) || 1)}
          />
          <button
            type="button"
            className="icon-button"
            aria-label="Una persona más"
            onClick={() => set(people + 1)}
            disabled={people >= 12}
          >
            <Plus size={18} aria-hidden />
          </button>
        </div>
        <FieldError
          id={peopleId + '-error'}
          message={formState.errors.people?.message}
        />
      </div>
      <fieldset className="field">
        <legend>¿Qué tipo de alimentación siguen?</legend>
        <p className="hint">Se aplica siempre, como una restricción.</p>
        <div className="choice-grid">
          {(Object.keys(dietLabels) as Diet[]).map((value) => (
            <label key={value} className="choice">
              <input
                type="radio"
                name="diet"
                value={value}
                checked={diet === value}
                onChange={() => setValue('diet', value, { shouldDirty: true })}
              />
              <span>{dietLabels[value]}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

export function RestrictionsSection() {
  const { watch, setValue } = useFormContext<PreferencesForm>();
  const restrictions = watch('restrictions');
  const allergens = useAllergens();
  const update = (code: string, value: string) => {
    const next = { ...restrictions };
    if (value === 'NONE') delete next[code];
    else next[code] = value as RestrictionKind;
    setValue('restrictions', next, { shouldDirty: true });
  };
  return (
    <div className="stack">
      <Status>
        Las alergias e intolerancias nunca se flexibilizan para completar un
        menú. Menutina no puede garantizar la ausencia de contaminación cruzada
        ni de alérgenos no declarados en etiquetas: revisalas siempre.
      </Status>
      {allergens.isPending && <Status>Cargando alérgenos…</Status>}
      {allergens.isError && (
        <Status tone="error">No pudimos cargar la lista de alérgenos.</Status>
      )}
      <ul className="option-list">
        {allergens.data?.map((a) => (
          <li key={a.code}>
            <label htmlFor={'allergen-' + a.code}>{a.label}</label>
            <select
              id={'allergen-' + a.code}
              value={restrictions[a.code] ?? 'NONE'}
              onChange={(e) => update(a.code, e.target.value)}
            >
              <option value="NONE">No</option>
              {(Object.keys(restrictionLabels) as RestrictionKind[]).map(
                (k) => (
                  <option key={k} value={k}>
                    {restrictionLabels[k]}
                  </option>
                ),
              )}
            </select>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function IngredientsSection() {
  const { watch, setValue } = useFormContext<PreferencesForm>();
  const selected = watch('ingredients');
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query.trim());
  const results = useIngredientSearch(deferred);
  const selectedIds = useMemo(() => Object.keys(selected), [selected]);
  const known = useIngredientNames(selectedIds);
  const names = new Map(
    [...(known.data ?? []), ...(results.data ?? [])].map((i) => [i.id, i.name]),
  );
  const searchId = useId();
  const update = (id: string, value: string) => {
    const next = { ...selected };
    if (value === 'NONE') delete next[id];
    else next[id] = value as IngredientKind;
    setValue('ingredients', next, { shouldDirty: true });
  };
  const select = (id: string, label: string) => (
    <select
      aria-label={'Preferencia para ' + label}
      value={selected[id] ?? 'NONE'}
      onChange={(e) => update(id, e.target.value)}
    >
      <option value="NONE">Sin marcar</option>
      {(Object.keys(ingredientLabels) as IngredientKind[]).map((k) => (
        <option key={k} value={k}>
          {ingredientLabels[k]}
        </option>
      ))}
    </select>
  );
  return (
    <div className="stack">
      <p className="hint">
        Los favoritos se priorizan sin limitar el menú a ellos. Lo que marques
        como “No lo como” se excluye siempre.
      </p>
      {selectedIds.length > 0 && (
        <div>
          <h3 className="subheading">Tu selección</h3>
          <ul className="chips">
            {selectedIds.map((id) => {
              const label = names.get(id) ?? id;
              return (
                <li
                  key={id}
                  className={'chip chip-' + selected[id]?.toLowerCase()}
                >
                  <span>
                    {label} · {ingredientLabels[selected[id] as IngredientKind]}
                  </span>
                  <button
                    type="button"
                    className="chip-remove"
                    aria-label={'Quitar ' + label}
                    onClick={() => update(id, 'NONE')}
                  >
                    <X size={14} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="field">
        <label htmlFor={searchId}>Buscar ingredientes</label>
        <div className="search-input">
          <Search size={18} aria-hidden />
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder="Ej.: morrón, pollo, lentejas"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>
      {results.isError && (
        <Status tone="error">No pudimos buscar ingredientes.</Status>
      )}
      {results.data && results.data.length === 0 && (
        <Status>No encontramos ingredientes con ese nombre.</Status>
      )}
      <ul className="option-list" aria-busy={results.isFetching}>
        {results.data?.map((i) => (
          <li key={i.id}>
            <span>{i.name}</span>
            {select(i.id, i.name)}
          </li>
        ))}
      </ul>
    </div>
  );
}

const repeatOptions = [0, 3, 5, 7, 10, 14, 21, 30];
export function RoutineSection() {
  const { watch, setValue, register, formState } =
    useFormContext<PreferencesForm>();
  const frequencies = watch('frequencies');
  const preset = watch('preset');
  const groups = useRecipeGroups();
  const total = Object.values(frequencies).reduce((a, b) => a + b, 0);
  const repeatId = useId();
  const updateFrequency = (code: string, value: string) => {
    const next = { ...frequencies };
    if (value === '') delete next[code];
    else next[code] = Number(value);
    setValue('frequencies', next, { shouldDirty: true, shouldValidate: true });
  };
  return (
    <div className="stack">
      <div className="field">
        <label htmlFor={repeatId}>¿Cada cuánto puede repetirse un plato?</label>
        <select
          id={repeatId}
          {...register('minRepeatDays', { valueAsNumber: true })}
        >
          {repeatOptions.map((d) => (
            <option key={d} value={d}>
              {d === 0 ? 'Sin restricción' : 'Cada ' + d + ' días como mínimo'}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="field">
        <legend>¿Cuántas veces por semana te gustaría comer…?</legend>
        <p className="hint">
          Opcional. Hay {SLOTS_PER_WEEK} comidas por semana; elegiste {total}.
        </p>
        {groups.isError && (
          <Status tone="error">No pudimos cargar los grupos.</Status>
        )}
        <ul className="option-list">
          {groups.data?.map((g) => (
            <li key={g.code}>
              <label htmlFor={'group-' + g.code}>{g.label}</label>
              <select
                id={'group-' + g.code}
                value={frequencies[g.code] ?? ''}
                onChange={(e) => updateFrequency(g.code, e.target.value)}
              >
                <option value="">Sin preferencia</option>
                {Array.from({ length: 8 }, (_, n) => (
                  <option key={n} value={n}>
                    {n === 0 ? 'Nunca' : n + (n === 1 ? ' vez' : ' veces')}
                  </option>
                ))}
              </select>
            </li>
          ))}
        </ul>
        <FieldError
          id="frequencies-error"
          message={rootMessage(formState.errors.frequencies)}
        />
      </fieldset>
      <fieldset className="field">
        <legend>¿Qué priorizamos al armar tu menú?</legend>
        <div className="choice-grid">
          {(Object.keys(presetLabels) as Preset[]).map((value) => (
            <label key={value} className="choice choice-detail">
              <input
                type="radio"
                name="preset"
                value={value}
                checked={preset === value}
                onChange={() =>
                  setValue('preset', value, { shouldDirty: true })
                }
              />
              <span>
                <strong>{presetLabels[value].title}</strong>
                <small>{presetLabels[value].detail}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {preset === 'CUSTOM' && (
        <fieldset className="field">
          <legend>Peso de cada criterio (0 a 10)</legend>
          <div className="weights">
            {(
              [
                ['taste', 'Gustos y variedad'],
                ['nutrition', 'Objetivos nutricionales'],
                ['shopping', 'Compras eficientes'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="field">
                <span>{label}</span>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.5}
                  inputMode="decimal"
                  {...register(('weights.' + key) as 'weights.taste', {
                    valueAsNumber: true,
                  })}
                />
              </label>
            ))}
          </div>
          <FieldError
            id="weights-error"
            message={rootMessage(formState.errors.weights)}
          />
        </fieldset>
      )}
    </div>
  );
}
