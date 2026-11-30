import { useDeferredValue, useId, useState, type ReactNode } from 'react';
import {
  FormProvider,
  useFieldArray,
  useForm,
  useFormContext,
} from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import {
  useIngredientSearch,
  useRecipeGroups,
  type CodeLabel,
} from '@/features/catalog/queries';
import {
  recipeSchema,
  stateLabels,
  unitLabels,
  type FoodState,
  type RecipeForm,
  type Unit,
} from './model';

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="field-error" role="alert">
      {message}
    </p>
  ) : null;
}

type FormProps = {
  initial: RecipeForm;
  submitLabel: string;
  pending: boolean;
  onSubmit: (form: RecipeForm) => void;
  children?: ReactNode;
};

/**
 * Formulario de receta compartido por recetas propias y carga editorial. Espera los grupos
 * para que el selector muestre el valor guardado desde el primer render.
 */
export function RecipeFormView(props: FormProps) {
  const groups = useRecipeGroups();
  if (groups.isPending) return <Status>Cargando el formulario…</Status>;
  if (groups.isError)
    return (
      <div className="stack">
        <Status tone="error">No pudimos cargar los grupos de recetas.</Status>
        <div>
          <Button variant="secondary" onClick={() => void groups.refetch()}>
            Reintentar
          </Button>
        </div>
      </div>
    );
  return <LoadedForm {...props} groups={groups.data} />;
}

function LoadedForm({
  initial,
  submitLabel,
  pending,
  onSubmit,
  children,
  groups,
}: FormProps & { groups: CodeLabel[] }) {
  const form = useForm<RecipeForm>({
    resolver: zodResolver(recipeSchema),
    defaultValues: initial,
  });
  const { register, formState } = form;
  const errors = formState.errors;
  const ids = {
    title: useId(),
    description: useId(),
    servings: useId(),
    group: useId(),
    tags: useId(),
  };
  return (
    <FormProvider {...form}>
      <form className="stack" noValidate onSubmit={form.handleSubmit(onSubmit)}>
        <section className="card stack" aria-labelledby={ids.title + '-h'}>
          <h2 id={ids.title + '-h'}>Datos generales</h2>
          <div className="field">
            <label htmlFor={ids.title}>Título</label>
            <input
              id={ids.title}
              aria-invalid={Boolean(errors.title)}
              aria-describedby={ids.title + '-e'}
              {...register('title')}
            />
            <FieldError id={ids.title + '-e'} message={errors.title?.message} />
          </div>
          <div className="field">
            <label htmlFor={ids.description}>Descripción (opcional)</label>
            <textarea
              id={ids.description}
              rows={3}
              aria-invalid={Boolean(errors.description)}
              {...register('description')}
            />
            <FieldError
              id={ids.description + '-e'}
              message={errors.description?.message}
            />
          </div>
          <div className="grid-2">
            <div className="field">
              <label htmlFor={ids.servings}>Porciones de la receta</label>
              <input
                id={ids.servings}
                type="number"
                inputMode="numeric"
                min={1}
                max={24}
                aria-invalid={Boolean(errors.servings)}
                {...register('servings', { valueAsNumber: true })}
              />
              <FieldError
                id={ids.servings + '-e'}
                message={errors.servings && 'Indicá de 1 a 24 porciones.'}
              />
            </div>
            <div className="field">
              <label htmlFor={ids.group}>Grupo principal</label>
              <select
                id={ids.group}
                aria-invalid={Boolean(errors.group)}
                {...register('group')}
              >
                <option value="">Elegí un grupo</option>
                {groups.map((g) => (
                  <option key={g.code} value={g.code}>
                    {g.label}
                  </option>
                ))}
              </select>
              <FieldError
                id={ids.group + '-e'}
                message={errors.group?.message}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor={ids.tags}>Etiquetas (opcional)</label>
            <input
              id={ids.tags}
              aria-describedby={ids.tags + '-h ' + ids.tags + '-e'}
              aria-invalid={Boolean(errors.tags)}
              {...register('tags')}
            />
            <p id={ids.tags + '-h'} className="hint">
              Separalas con comas. Ej.: rápida, horno
            </p>
            <FieldError id={ids.tags + '-e'} message={errors.tags?.message} />
          </div>
        </section>
        <LinesSection />
        <StepsSection />
        {children}
        <div className="actions sticky-actions">
          <button
            type="submit"
            className="button button-primary"
            disabled={pending}
          >
            {pending ? 'Guardando…' : submitLabel}
          </button>
        </div>
      </form>
    </FormProvider>
  );
}

function LinesSection() {
  const { control, register, formState } = useFormContext<RecipeForm>();
  const { fields, append, remove } = useFieldArray({ control, name: 'lines' });
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query.trim());
  const results = useIngredientSearch(deferred, 10);
  const searchId = useId();
  const errors = formState.errors.lines;
  return (
    <section className="card stack" aria-labelledby={searchId + '-h'}>
      <h2 id={searchId + '-h'}>Ingredientes</h2>
      <p className="hint">
        Cada ingrediente se identifica en el catálogo: así podemos revisar
        alérgenos, derivados y cantidades.
      </p>
      {fields.length > 0 && (
        <ol className="line-list">
          {fields.map((field, index) => {
            const line = errors?.[index];
            const prefix = searchId + '-' + index;
            return (
              <li key={field.id} className="line-item">
                <strong id={prefix + '-name'}>{field.name}</strong>
                <div className="line-fields">
                  <label className="sr-only" htmlFor={prefix + '-q'}>
                    Cantidad de {field.name}
                  </label>
                  <input
                    id={prefix + '-q'}
                    inputMode="decimal"
                    aria-invalid={Boolean(line?.quantity)}
                    aria-describedby={prefix + '-e'}
                    {...register(`lines.${index}.quantity`)}
                  />
                  <label className="sr-only" htmlFor={prefix + '-u'}>
                    Unidad de {field.name}
                  </label>
                  <select
                    id={prefix + '-u'}
                    {...register(`lines.${index}.unit`)}
                  >
                    {(Object.keys(unitLabels) as Unit[]).map((u) => (
                      <option key={u} value={u}>
                        {unitLabels[u]}
                      </option>
                    ))}
                  </select>
                  <label className="sr-only" htmlFor={prefix + '-s'}>
                    Estado de {field.name}
                  </label>
                  <select
                    id={prefix + '-s'}
                    {...register(`lines.${index}.state`)}
                  >
                    {(Object.keys(stateLabels) as FoodState[]).map((s) => (
                      <option key={s} value={s}>
                        {stateLabels[s]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={'Quitar ' + field.name}
                    onClick={() => remove(index)}
                  >
                    <Trash2 size={18} aria-hidden />
                  </button>
                </div>
                <label className="sr-only" htmlFor={prefix + '-n'}>
                  Aclaración para {field.name}
                </label>
                <input
                  id={prefix + '-n'}
                  placeholder="Aclaración opcional (ej.: en cubos)"
                  {...register(`lines.${index}.note`)}
                />
                <FieldError
                  id={prefix + '-e'}
                  message={line?.quantity?.message ?? line?.note?.message}
                />
              </li>
            );
          })}
        </ol>
      )}
      <FieldError
        id={searchId + '-lines'}
        message={errors?.message ?? errors?.root?.message}
      />
      <div className="field">
        <label htmlFor={searchId}>Agregar ingrediente</label>
        <div className="search-input">
          <Search size={18} aria-hidden />
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder="Ej.: morrón, arroz, choclo en lata"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>
      {deferred && results.data?.length === 0 && (
        <Status>No encontramos ingredientes con ese nombre.</Status>
      )}
      {results.isError && (
        <Status tone="error">No pudimos buscar ingredientes.</Status>
      )}
      {deferred && (
        <ul className="option-list" aria-busy={results.isFetching}>
          {results.data?.map((i) => (
            <li key={i.id}>
              <span>
                {i.name}
                {i.aliases.length > 0 && (
                  <small className="hint"> · {i.aliases.join(', ')}</small>
                )}
              </span>
              <Button
                variant="secondary"
                aria-label={'Agregar ' + i.name}
                onClick={() => {
                  append({
                    ingredientId: i.id,
                    name: i.name,
                    quantity: '',
                    unit: 'G',
                    state: 'RAW',
                    note: '',
                  });
                  setQuery('');
                }}
              >
                <Plus size={16} aria-hidden /> Agregar
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function StepsSection() {
  const { control, register, formState } = useFormContext<RecipeForm>();
  const { fields, append, remove } = useFieldArray({ control, name: 'steps' });
  const id = useId();
  const errors = formState.errors.steps;
  return (
    <section className="card stack" aria-labelledby={id + '-h'}>
      <h2 id={id + '-h'}>Preparación</h2>
      <ol className="step-list">
        {fields.map((field, index) => (
          <li key={field.id} className="field">
            <label htmlFor={id + '-' + index}>Paso {index + 1}</label>
            <div className="step-row">
              <textarea
                id={id + '-' + index}
                rows={2}
                aria-invalid={Boolean(errors?.[index]?.text)}
                aria-describedby={id + '-' + index + '-e'}
                {...register(`steps.${index}.text`)}
              />
              <button
                type="button"
                className="icon-button"
                aria-label={'Quitar paso ' + (index + 1)}
                disabled={fields.length === 1}
                onClick={() => remove(index)}
              >
                <Trash2 size={18} aria-hidden />
              </button>
            </div>
            <FieldError
              id={id + '-' + index + '-e'}
              message={errors?.[index]?.text?.message}
            />
          </li>
        ))}
      </ol>
      <FieldError id={id + '-e'} message={errors?.message} />
      <div>
        <Button
          variant="secondary"
          disabled={fields.length >= 30}
          onClick={() => append({ text: '' })}
        >
          <Plus size={16} aria-hidden /> Agregar paso
        </Button>
      </div>
    </section>
  );
}
