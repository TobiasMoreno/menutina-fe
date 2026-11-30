import { useDeferredValue, useId, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import {
  ArrowLeft,
  ChevronRight,
  Heart,
  History,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { isApiError } from '@/api/client';
import { Button, buttonVariants } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import {
  labelOf,
  useAllergens,
  useRecipeGroups,
} from '@/features/catalog/queries';
import { RecipeFormView } from './recipe-form';
import { EvidenceSummary, NutritionTable, namesOf } from './evaluation';
import {
  emptyRecipe,
  formatQuantity,
  stateLabels,
  toForm,
  toInput,
  type Evaluation,
  type RecipeVersion,
} from './model';
import {
  useCreateRecipe,
  useDeleteRecipe,
  useRecipe,
  useRecipeImage,
  useRecipeList,
  useRecipeVersion,
  useToggleFavorite,
  useUpdateRecipe,
  type RecipeScope,
} from './queries';

const scopes: { value: RecipeScope; label: string }[] = [
  { value: 'catalog', label: 'Catálogo' },
  { value: 'mine', label: 'Mías' },
  { value: 'favorites', label: 'Favoritas' },
];
const emptyText: Record<RecipeScope, string> = {
  catalog: 'Todavía no hay recetas publicadas en el catálogo.',
  mine: 'Todavía no cargaste recetas propias.',
  favorites: 'Todavía no marcaste recetas como favoritas.',
};

export function RecipesPage() {
  const [params, setParams] = useSearchParams();
  const scope = (scopes.find((s) => s.value === params.get('ver'))?.value ??
    'catalog') as RecipeScope;
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query.trim());
  const list = useRecipeList(scope, deferred);
  const groups = useRecipeGroups();
  const allergens = useAllergens();
  const searchId = useId();
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <main id="contenido" className="page">
      <div className="page-title">
        <h1>Recetas</h1>
        <Link className={buttonVariants()} to="/app/recetas/nueva">
          <Plus size={18} aria-hidden /> Nueva receta
        </Link>
      </div>
      <nav aria-label="Colecciones de recetas">
        <ul className="tabs">
          {scopes.map((s) => (
            <li key={s.value}>
              <Link
                to={'?ver=' + s.value}
                aria-current={s.value === scope ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  setParams({ ver: s.value });
                }}
              >
                {s.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="field">
        <label htmlFor={searchId}>Buscar por título</label>
        <div className="search-input">
          <Search size={18} aria-hidden />
          <input
            id={searchId}
            type="search"
            value={query}
            placeholder="Ej.: tarta, guiso, ñoquis"
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>
      {list.isPending && <Status>Cargando recetas…</Status>}
      {list.isError && (
        <div className="stack">
          <Status tone="error">No pudimos cargar las recetas.</Status>
          <div>
            <Button variant="secondary" onClick={() => void list.refetch()}>
              Reintentar
            </Button>
          </div>
        </div>
      )}
      {list.isSuccess && items.length === 0 && (
        <Status>
          {deferred ? 'No hay recetas con ese título.' : emptyText[scope]}
        </Status>
      )}
      {items.length > 0 && (
        <ul className="link-list" aria-busy={list.isFetching}>
          {items.map((r) => (
            <li key={r.id}>
              <Link className="row-link" to={'/app/recetas/' + r.id}>
                <span>
                  <strong>
                    {r.title}
                    {r.favorite && (
                      <Heart
                        size={14}
                        className="inline-icon"
                        aria-label="Favorita"
                      />
                    )}
                  </strong>
                  <small>
                    {labelOf(groups.data, r.group)} · {r.servings} porciones
                    {r.evidence.allergens.length > 0 &&
                      ' · Contiene ' +
                        r.evidence.allergens
                          .map((a) => labelOf(allergens.data, a))
                          .join(', ')}
                    {!r.evidence.complete && ' · Evidencia incompleta'}
                  </small>
                </span>
                <ChevronRight size={18} aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {list.hasNextPage && (
        <div>
          <Button
            variant="secondary"
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            {list.isFetchingNextPage ? 'Cargando…' : 'Ver más'}
          </Button>
        </div>
      )}
    </main>
  );
}

export function RecipeImage({
  imageId,
  title,
}: {
  imageId: string | null;
  title: string;
}) {
  const image = useRecipeImage(imageId);
  if (!imageId || !image.data) return null;
  return <img className="recipe-image" src={image.data} alt={title} />;
}

/** Versión y evaluación: ingredientes, pasos, alérgenos y aporte por porción. */
export function VersionView({
  version,
  evaluation,
}: {
  version: RecipeVersion;
  evaluation: Evaluation;
}) {
  const groups = useRecipeGroups();
  const names = namesOf(version);
  return (
    <>
      <RecipeImage imageId={version.imageId} title={version.title} />
      <p className="eyebrow">
        {labelOf(groups.data, version.group)} · {version.servings} porciones
        {version.tags.length > 0 && ' · ' + version.tags.join(', ')}
      </p>
      {version.description && <p className="lead">{version.description}</p>}
      {evaluation.unavailable.length > 0 && (
        <Status tone="error">
          Algunos ingredientes ya no están disponibles (
          {evaluation.unavailable.map((id) => names.get(id) ?? id).join(', ')}
          ). Reemplazalos para que la receta pueda usarse en un menú.
        </Status>
      )}
      <section className="card stack" aria-labelledby="ingredientes">
        <h2 id="ingredientes">Ingredientes</h2>
        <ul className="ingredient-list">
          {version.lines.map((l, i) => (
            <li key={i}>
              <span>
                {l.ingredientName}
                {l.note && <small> · {l.note}</small>}
                {l.state === 'COOKED' && (
                  <small> · {stateLabels.COOKED.toLowerCase()}</small>
                )}
                {!l.available && <small> · no disponible</small>}
              </span>
              <span className="quantity">
                {formatQuantity(l.quantity, l.unit)}
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="card stack" aria-labelledby="preparacion">
        <h2 id="preparacion">Preparación</h2>
        <ol className="steps">
          {version.steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      </section>
      <section className="card stack" aria-labelledby="restricciones">
        <h2 id="restricciones">Alérgenos y alimentación</h2>
        <EvidenceSummary evidence={evaluation.evidence} names={names} />
      </section>
      <section className="card stack" aria-labelledby="nutricion">
        <h2 id="nutricion">Aporte por porción</h2>
        <NutritionTable nutrition={evaluation.nutrition} names={names} />
        <p className="hint">
          Calculado con fichas de composición y factores documentados. Un dato
          faltante deja el valor incompleto: nunca se cuenta como cero.
        </p>
      </section>
    </>
  );
}

function BackToRecipes() {
  return (
    <Link className="back" to="/app/recetas">
      <ArrowLeft size={16} aria-hidden /> Recetas
    </Link>
  );
}
function NotFoundOrError({ error }: { error: unknown }) {
  return (
    <Status tone="error">
      {isApiError(error, 'RECIPE_NOT_FOUND')
        ? 'No encontramos la receta o no tenés acceso.'
        : 'No pudimos cargar la receta.'}
    </Status>
  );
}

export function RecipeDetailPage() {
  const { id = '' } = useParams();
  const recipe = useRecipe(id);
  const favorite = useToggleFavorite(id);
  const remove = useDeleteRecipe(id);
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  if (recipe.isPending)
    return (
      <main id="contenido" className="page">
        <BackToRecipes />
        <Status>Cargando la receta…</Status>
      </main>
    );
  if (recipe.isError)
    return (
      <main id="contenido" className="page">
        <BackToRecipes />
        <h1>Receta</h1>
        <NotFoundOrError error={recipe.error} />
      </main>
    );
  const r = recipe.data;
  return (
    <main id="contenido" className="page">
      <BackToRecipes />
      <h1>{r.version.title}</h1>
      <div className="actions">
        <Button
          variant="secondary"
          aria-pressed={r.favorite}
          disabled={favorite.isPending}
          onClick={() => favorite.mutate(!r.favorite)}
        >
          <Heart
            size={18}
            aria-hidden
            fill={r.favorite ? 'currentColor' : 'none'}
          />
          {r.favorite ? 'Quitar de favoritas' : 'Marcar como favorita'}
        </Button>
        {r.owned && (
          <Link
            className={buttonVariants({ variant: 'secondary' })}
            to={'/app/recetas/' + id + '/editar'}
          >
            <Pencil size={18} aria-hidden /> Editar
          </Link>
        )}
      </div>
      {favorite.isError && (
        <Status tone="error">No pudimos actualizar tus favoritas.</Status>
      )}
      <p className="hint">
        {r.visibility === 'CATALOG'
          ? 'Receta del catálogo revisada por el equipo editorial.'
          : 'Receta privada: sólo vos la ves.'}{' '}
        Versión {r.version.version}.
      </p>
      <VersionView version={r.version} evaluation={r.evaluation} />
      {r.owned && r.history.length > 1 && (
        <section className="card stack" aria-labelledby="historial">
          <h2 id="historial">Versiones anteriores</h2>
          <p className="hint">
            Editar crea una versión nueva. Las anteriores se conservan sin
            cambios para tus menús.
          </p>
          <ul className="link-list">
            {r.history
              .filter((v) => v !== r.version.version)
              .reverse()
              .map((v) => (
                <li key={v}>
                  <Link
                    className="row-link"
                    to={'/app/recetas/' + id + '/versiones/' + v}
                  >
                    <History size={20} aria-hidden />
                    <span>Versión {v}</span>
                    <ChevronRight size={18} aria-hidden />
                  </Link>
                </li>
              ))}
          </ul>
        </section>
      )}
      {r.owned && (
        <section className="card card-danger stack" aria-labelledby="borrar">
          <h2 id="borrar">Borrar receta</h2>
          <p className="hint">
            Deja de aparecer en tus recetas y en futuros menús.
          </p>
          {confirming ? (
            <div className="actions">
              <Button
                className="button-danger"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate(undefined, {
                    onSuccess: () =>
                      void navigate('/app/recetas?ver=mine', {
                        state: { deleted: true },
                      }),
                  })
                }
              >
                <Trash2 size={18} aria-hidden /> Sí, borrar
              </Button>
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                Cancelar
              </Button>
            </div>
          ) : (
            <div>
              <Button variant="secondary" onClick={() => setConfirming(true)}>
                <Trash2 size={18} aria-hidden /> Borrar
              </Button>
            </div>
          )}
          {remove.isError && (
            <Status tone="error">No pudimos borrar la receta.</Status>
          )}
        </section>
      )}
    </main>
  );
}

export function RecipeVersionPage() {
  const { id = '', version = '' } = useParams();
  const found = useRecipeVersion(id, Number(version));
  return (
    <main id="contenido" className="page">
      <Link className="back" to={'/app/recetas/' + id}>
        <ArrowLeft size={16} aria-hidden /> Versión vigente
      </Link>
      {found.isPending && <Status>Cargando la versión…</Status>}
      {found.isError && <NotFoundOrError error={found.error} />}
      {found.isSuccess && (
        <>
          <h1>{found.data.version.title}</h1>
          <Status>
            Estás viendo la versión {found.data.version.version}, conservada sin
            cambios.
          </Status>
          <VersionView
            version={found.data.version}
            evaluation={found.data.evaluation}
          />
        </>
      )}
    </main>
  );
}

function saveError(error: unknown) {
  if (isApiError(error, 'VERSION_CONFLICT'))
    return 'La receta cambió en otra sesión. Recargá la página antes de guardar.';
  if (isApiError(error)) return error.message;
  return 'No pudimos guardar la receta.';
}

export function NewRecipePage() {
  const create = useCreateRecipe();
  const navigate = useNavigate();
  return (
    <main id="contenido" className="page">
      <BackToRecipes />
      <h1>Nueva receta</h1>
      <p className="lead">Tus recetas son privadas: sólo vos las ves.</p>
      {create.isError && (
        <Status tone="error">{saveError(create.error)}</Status>
      )}
      <RecipeFormView
        initial={emptyRecipe}
        submitLabel="Guardar receta"
        pending={create.isPending}
        onSubmit={(form) =>
          create.mutate(toInput(form), {
            onSuccess: (r) => void navigate('/app/recetas/' + r.id),
          })
        }
      />
    </main>
  );
}

export function EditRecipePage() {
  const { id = '' } = useParams();
  const recipe = useRecipe(id);
  const update = useUpdateRecipe(id);
  const navigate = useNavigate();
  return (
    <main id="contenido" className="page">
      <Link className="back" to={'/app/recetas/' + id}>
        <ArrowLeft size={16} aria-hidden /> Volver a la receta
      </Link>
      <h1>Editar receta</h1>
      {recipe.isPending && <Status>Cargando la receta…</Status>}
      {recipe.isError && <NotFoundOrError error={recipe.error} />}
      {recipe.isSuccess && !recipe.data.owned && (
        <Status tone="error">Sólo podés editar tus propias recetas.</Status>
      )}
      {recipe.isSuccess && recipe.data.owned && (
        <>
          <p className="lead">
            Guardar crea la versión {recipe.data.version.version + 1}. La
            versión actual se conserva sin cambios.
          </p>
          {update.isError && (
            <div className="stack">
              <Status tone="error">{saveError(update.error)}</Status>
              {isApiError(update.error, 'VERSION_CONFLICT') && (
                <div>
                  <Button
                    variant="secondary"
                    onClick={() => window.location.reload()}
                  >
                    Recargar
                  </Button>
                </div>
              )}
            </div>
          )}
          <RecipeFormView
            initial={toForm(recipe.data.version)}
            submitLabel="Guardar nueva versión"
            pending={update.isPending}
            onSubmit={(form) =>
              update.mutate(
                {
                  ...toInput(form),
                  expectedVersion: recipe.data.version.version,
                },
                { onSuccess: () => void navigate('/app/recetas/' + id) },
              )
            }
          />
        </>
      )}
    </main>
  );
}
