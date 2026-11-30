import { useId, useState } from 'react';
import {
  Link,
  Outlet,
  useNavigate,
  useOutletContext,
  useParams,
} from 'react-router';
import { ArrowLeft, ChevronRight, ImageUp, Plus } from 'lucide-react';
import { isApiError } from '@/api/client';
import { Button, buttonVariants } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import type { Profile } from '@/features/account/member';
import { labelOf, useRecipeGroups } from '@/features/catalog/queries';
import { RecipeFormView } from '@/features/recipes/recipe-form';
import { RecipeImage, VersionView } from '@/features/recipes/pages';
import { emptyRecipe, toForm, toInput } from '@/features/recipes/model';
import {
  licenseLabels,
  statusLabels,
  useAddDraft,
  useCreateEditorial,
  useEditorialList,
  useEditorialRecipe,
  useTransition,
  useUploadImage,
  type EditorialAction,
  type EditorialRecipe,
  type ImageLicense,
  type RecipeStatus,
} from './queries';

/** La interfaz oculta lo que el servidor igual rechaza: el rol se verifica en cada solicitud. */
export function RequireAdmin() {
  const profile = useOutletContext<Profile>();
  if (profile.role !== 'ADMIN')
    return (
      <main id="contenido" className="page">
        <h1>Sin acceso</h1>
        <Status tone="error">
          Esta sección es exclusiva de administración.
        </Status>
      </main>
    );
  return <Outlet context={profile} />;
}

const statuses = Object.keys(statusLabels) as RecipeStatus[];

export function EditorialListPage() {
  const [status, setStatus] = useState<RecipeStatus | ''>('PENDING_REVIEW');
  const list = useEditorialList(status);
  const groups = useRecipeGroups();
  const filterId = useId();
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <main id="contenido" className="page">
      <Link className="back" to="/app/perfil">
        <ArrowLeft size={16} aria-hidden /> Perfil
      </Link>
      <div className="page-title">
        <h1>Catálogo editorial</h1>
        <Link className={buttonVariants()} to="/app/admin/recetas/nueva">
          <Plus size={18} aria-hidden /> Cargar receta
        </Link>
      </div>
      <p className="lead">
        Cada versión pasa por revisión humana antes de publicarse. Publicar
        archiva la versión anterior.
      </p>
      <div className="field">
        <label htmlFor={filterId}>Estado de la última versión</label>
        <select
          id={filterId}
          value={status}
          onChange={(e) => setStatus(e.target.value as RecipeStatus | '')}
        >
          <option value="">Todos</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {statusLabels[s]}
            </option>
          ))}
        </select>
      </div>
      {list.isPending && <Status>Cargando el catálogo…</Status>}
      {list.isError && (
        <Status tone="error">No pudimos cargar el catálogo editorial.</Status>
      )}
      {list.isSuccess && items.length === 0 && (
        <Status>No hay recetas en este estado.</Status>
      )}
      {items.length > 0 && (
        <ul className="link-list">
          {items.map((r) => (
            <li key={r.id}>
              <Link className="row-link" to={'/app/admin/recetas/' + r.id}>
                <span>
                  <strong>{r.title}</strong>
                  <small>
                    {labelOf(groups.data, r.group)} · v{r.latestVersion}{' '}
                    {statusLabels[r.latestStatus].toLowerCase()}
                    {r.publishedVersion !== null &&
                      ' · publicada v' + r.publishedVersion}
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
          <Button variant="secondary" onClick={() => void list.fetchNextPage()}>
            Ver más
          </Button>
        </div>
      )}
    </main>
  );
}

function ImageField({
  imageId,
  onChange,
}: {
  imageId: string | null;
  onChange: (id: string | null) => void;
}) {
  const upload = useUploadImage();
  const [file, setFile] = useState<File | null>(null);
  const [license, setLicense] = useState<ImageLicense>('OWN');
  const [credit, setCredit] = useState('');
  const id = useId();
  return (
    <section className="card stack" aria-labelledby={id + '-h'}>
      <h2 id={id + '-h'}>Imagen (opcional)</h2>
      <p className="hint">
        Sólo imágenes propias, generadas o con derechos comerciales comprobados.
        Se guardan en WebP sin metadatos (EXIF, ubicación).
      </p>
      {imageId && (
        <>
          <RecipeImage imageId={imageId} title="Imagen seleccionada" />
          <div>
            <Button variant="secondary" onClick={() => onChange(null)}>
              Quitar imagen
            </Button>
          </div>
        </>
      )}
      <div className="field">
        <label htmlFor={id + '-f'}>Archivo JPEG, PNG o WebP (hasta 5 MB)</label>
        <input
          id={id + '-f'}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>
      <div className="grid-2">
        <div className="field">
          <label htmlFor={id + '-l'}>Licencia</label>
          <select
            id={id + '-l'}
            value={license}
            onChange={(e) => setLicense(e.target.value as ImageLicense)}
          >
            {(Object.keys(licenseLabels) as ImageLicense[]).map((l) => (
              <option key={l} value={l}>
                {licenseLabels[l]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={id + '-c'}>Autoría o procedencia</label>
          <input
            id={id + '-c'}
            value={credit}
            maxLength={200}
            onChange={(e) => setCredit(e.target.value)}
          />
        </div>
      </div>
      {upload.isError && (
        <Status tone="error">
          {isApiError(upload.error)
            ? upload.error.message
            : 'No pudimos subir la imagen.'}
        </Status>
      )}
      <div>
        <Button
          variant="secondary"
          disabled={!file || credit.trim().length < 2 || upload.isPending}
          onClick={() =>
            file &&
            upload.mutate(
              { file, license, credit },
              { onSuccess: (image) => onChange(image.id) },
            )
          }
        >
          <ImageUp size={18} aria-hidden />
          {upload.isPending ? 'Subiendo…' : 'Subir imagen'}
        </Button>
      </div>
    </section>
  );
}

function saveError(error: unknown) {
  if (isApiError(error, 'VERSION_CONFLICT'))
    return 'La receta cambió en otra sesión. Recargá antes de guardar.';
  return isApiError(error) ? error.message : 'No pudimos guardar la receta.';
}

export function EditorialNewPage() {
  const create = useCreateEditorial();
  const navigate = useNavigate();
  const [imageId, setImageId] = useState<string | null>(null);
  return (
    <main id="contenido" className="page">
      <Link className="back" to="/app/admin/recetas">
        <ArrowLeft size={16} aria-hidden /> Catálogo editorial
      </Link>
      <h1>Cargar receta</h1>
      <p className="lead">Se guarda como borrador para revisión.</p>
      {create.isError && (
        <Status tone="error">{saveError(create.error)}</Status>
      )}
      <RecipeFormView
        initial={emptyRecipe}
        submitLabel="Guardar borrador"
        pending={create.isPending}
        onSubmit={(form) =>
          create.mutate(
            { ...toInput(form), imageId },
            {
              onSuccess: (r) => void navigate('/app/admin/recetas/' + r.id),
            },
          )
        }
      >
        <ImageField imageId={imageId} onChange={setImageId} />
      </RecipeFormView>
    </main>
  );
}

export function EditorialDraftPage() {
  const { id = '' } = useParams();
  const recipe = useEditorialRecipe(id);
  return (
    <main id="contenido" className="page">
      <Link className="back" to={'/app/admin/recetas/' + id}>
        <ArrowLeft size={16} aria-hidden /> Volver a la receta
      </Link>
      <h1>Nueva versión</h1>
      {recipe.isPending && <Status>Cargando la receta…</Status>}
      {recipe.isError && (
        <Status tone="error">No pudimos cargar la receta.</Status>
      )}
      {recipe.isSuccess && <DraftForm recipe={recipe.data} />}
    </main>
  );
}
function DraftForm({ recipe }: { recipe: EditorialRecipe }) {
  const add = useAddDraft(recipe.id);
  const navigate = useNavigate();
  const [imageId, setImageId] = useState(recipe.latest.imageId);
  return (
    <>
      <p className="lead">
        Se crea la versión {recipe.latest.version + 1} como borrador. Si hay una
        versión en curso, queda archivada como reemplazada; la publicada se
        mantiene hasta publicar la nueva.
      </p>
      {add.isError && <Status tone="error">{saveError(add.error)}</Status>}
      <RecipeFormView
        initial={toForm(recipe.latest)}
        submitLabel="Guardar borrador"
        pending={add.isPending}
        onSubmit={(form) =>
          add.mutate(
            {
              ...toInput(form),
              imageId,
              expectedVersion: recipe.latest.version,
            },
            {
              onSuccess: () => void navigate('/app/admin/recetas/' + recipe.id),
            },
          )
        }
      >
        <ImageField imageId={imageId} onChange={setImageId} />
      </RecipeFormView>
    </>
  );
}

const actionsFor: Record<
  RecipeStatus,
  { action: EditorialAction; label: string }[]
> = {
  DRAFT: [
    { action: 'SUBMIT', label: 'Enviar a revisión' },
    { action: 'ARCHIVE', label: 'Archivar' },
  ],
  PENDING_REVIEW: [
    { action: 'APPROVE', label: 'Aprobar' },
    { action: 'REJECT', label: 'Rechazar' },
    { action: 'ARCHIVE', label: 'Archivar' },
  ],
  APPROVED: [
    { action: 'PUBLISH', label: 'Publicar' },
    { action: 'ARCHIVE', label: 'Archivar' },
  ],
  PUBLISHED: [{ action: 'ARCHIVE', label: 'Retirar del catálogo' }],
  ARCHIVED: [],
};

export function EditorialDetailPage() {
  const { id = '' } = useParams();
  const recipe = useEditorialRecipe(id);
  const transition = useTransition(id);
  const [reason, setReason] = useState('');
  const reasonId = useId();
  if (recipe.isPending)
    return (
      <main id="contenido" className="page">
        <Status>Cargando la receta…</Status>
      </main>
    );
  if (recipe.isError)
    return (
      <main id="contenido" className="page">
        <Link className="back" to="/app/admin/recetas">
          <ArrowLeft size={16} aria-hidden /> Catálogo editorial
        </Link>
        <Status tone="error">No encontramos la receta.</Status>
      </main>
    );
  const r = recipe.data;
  const latest = r.versions[0];
  const status = latest?.status ?? 'ARCHIVED';
  const act = (action: EditorialAction) =>
    transition.mutate(
      {
        version: r.latest.version,
        action,
        reason: action === 'REJECT' ? reason : null,
      },
      { onSuccess: () => setReason('') },
    );
  return (
    <main id="contenido" className="page">
      <Link className="back" to="/app/admin/recetas">
        <ArrowLeft size={16} aria-hidden /> Catálogo editorial
      </Link>
      <h1>{r.latest.title}</h1>
      <p className="eyebrow">
        Versión {r.latest.version}: {statusLabels[status]}
        {r.publishedVersion !== null && ' · publicada: v' + r.publishedVersion}
      </p>
      <section className="card stack" aria-labelledby="revision">
        <h2 id="revision">Revisión</h2>
        {!r.evaluation.evidence.complete && (
          <Status tone="error">
            Hay alimentos sin cobertura revisada: no se puede aprobar ni
            publicar hasta completarlos.
          </Status>
        )}
        {status === 'PENDING_REVIEW' && (
          <div className="field">
            <label htmlFor={reasonId}>Motivo (obligatorio para rechazar)</label>
            <textarea
              id={reasonId}
              rows={2}
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        )}
        <div className="actions">
          {actionsFor[status].map(({ action, label }) => (
            <Button
              key={action}
              variant={action === 'ARCHIVE' ? 'secondary' : 'primary'}
              disabled={
                transition.isPending ||
                (action === 'REJECT' && reason.trim() === '')
              }
              onClick={() => act(action)}
            >
              {label}
            </Button>
          ))}
          <Link
            className={buttonVariants({ variant: 'secondary' })}
            to={'/app/admin/recetas/' + id + '/editar'}
          >
            Editar en una versión nueva
          </Link>
        </div>
        {transition.isError && (
          <Status tone="error">
            {isApiError(transition.error)
              ? transition.error.message
              : 'No pudimos aplicar la acción.'}
          </Status>
        )}
        {transition.isSuccess && (
          <Status tone="success">Estado actualizado.</Status>
        )}
      </section>
      <VersionView version={r.latest} evaluation={r.evaluation} />
      <section className="card stack" aria-labelledby="versiones">
        <h2 id="versiones">Historial editorial</h2>
        <ol className="history">
          {r.versions.map((v) => (
            <li key={v.version}>
              <strong>
                Versión {v.version}: {statusLabels[v.status]}
              </strong>
              <ul>
                {v.events.map((e, i) => (
                  <li key={i}>
                    <time dateTime={e.createdAt}>
                      {new Date(e.createdAt).toLocaleString('es-AR')}
                    </time>{' '}
                    {e.fromStatus
                      ? statusLabels[e.fromStatus] + ' → '
                      : 'Creada como '}
                    {statusLabels[e.toStatus].toLowerCase()}
                    {e.reason && ': ' + e.reason}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
