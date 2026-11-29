import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FormProvider, useForm, type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import { isApiError } from '@/api/client';
import {
  emptyForm,
  preferencesSchema,
  toForm,
  toRequest,
  type Preferences,
  type PreferencesForm,
} from './model';
import { usePreferences, useSavePreferences } from './queries';
import {
  HouseholdSection,
  IngredientsSection,
  RestrictionsSection,
  RoutineSection,
} from './sections';

function saveErrorMessage(error: unknown): string {
  if (isApiError(error, 'REVISION_CONFLICT'))
    return 'Tus preferencias cambiaron en otra sesión. Recargá la página para ver la versión vigente antes de guardar.';
  if (isApiError(error)) return error.message;
  return 'No pudimos guardar tus preferencias.';
}
function usePreferencesForm(initial: Preferences | null) {
  return useForm<PreferencesForm>({
    resolver: zodResolver(preferencesSchema),
    defaultValues: initial ? toForm(initial) : emptyForm,
    mode: 'onTouched',
  });
}
function Loading({ query }: { query: ReturnType<typeof usePreferences> }) {
  if (query.isError)
    return (
      <>
        <Status tone="error">No pudimos cargar tus preferencias.</Status>
        <Button variant="secondary" onClick={() => void query.refetch()}>
          Reintentar
        </Button>
      </>
    );
  return <Status>Cargando tus preferencias…</Status>;
}

const steps: {
  title: string;
  intro: string;
  fields: FieldPath<PreferencesForm>[];
  body: ReactNode;
}[] = [
  {
    title: 'Tu hogar',
    intro: 'Contanos para cuántas personas cocinás.',
    fields: ['people', 'diet'],
    body: <HouseholdSection />,
  },
  {
    title: 'Alergias e intolerancias',
    intro: 'Marcá lo que nunca puede aparecer en tus comidas.',
    fields: ['restrictions'],
    body: <RestrictionsSection />,
  },
  {
    title: 'Tus gustos',
    intro: 'Elegí favoritos y lo que preferís no comer.',
    fields: ['ingredients'],
    body: <IngredientsSection />,
  },
  {
    title: 'Tu rutina',
    intro: 'Variedad, frecuencias y qué priorizar.',
    fields: ['minRepeatDays', 'frequencies', 'preset', 'weights'],
    body: <RoutineSection />,
  },
];

export function OnboardingPage() {
  const query = usePreferences();
  return (
    <main id="contenido" className="page">
      {query.isSuccess ? (
        <Onboarding initial={query.data} />
      ) : (
        <Loading query={query} />
      )}
    </main>
  );
}
/** Pasos locales; se guarda una sola vez al final para no registrar restricciones sin declarar. */
function Onboarding({ initial }: { initial: Preferences | null }) {
  const form = usePreferencesForm(initial);
  const save = useSavePreferences();
  const navigate = useNavigate();
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    heading.current?.focus();
  }, [index]);
  const step = steps[index] ?? steps[0]!;
  const last = index === steps.length - 1;
  const next = async () => {
    if (!(await form.trigger(step.fields))) return;
    if (!last) return setIndex(index + 1);
    const values = form.getValues();
    save.mutate(toRequest(values, initial?.revision ?? null, true), {
      onSuccess: () => void navigate('/app', { state: { onboarded: true } }),
    });
  };
  return (
    <FormProvider {...form}>
      <form
        className="stack"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void next();
        }}
      >
        <p className="eyebrow">
          Paso {index + 1} de {steps.length}
        </p>
        <ol className="progress" aria-label="Progreso del onboarding">
          {steps.map((s, i) => (
            <li
              key={s.title}
              className={i <= index ? 'done' : undefined}
              aria-current={i === index ? 'step' : undefined}
            >
              <span className="sr-only">{s.title}</span>
            </li>
          ))}
        </ol>
        <h1 ref={heading} tabIndex={-1}>
          {step.title}
        </h1>
        <p className="lead">{step.intro}</p>
        {step.body}
        {save.isError && (
          <Status tone="error">{saveErrorMessage(save.error)}</Status>
        )}
        <div className="actions">
          {index > 0 && (
            <Button variant="secondary" onClick={() => setIndex(index - 1)}>
              <ArrowLeft size={18} aria-hidden /> Anterior
            </Button>
          )}
          <Button type="submit" disabled={save.isPending}>
            {last ? (
              <>
                <Check size={18} aria-hidden />
                {save.isPending ? 'Guardando…' : 'Guardar y terminar'}
              </>
            ) : (
              <>
                Siguiente <ArrowRight size={18} aria-hidden />
              </>
            )}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}

export function PreferencesPage() {
  const query = usePreferences();
  return (
    <main id="contenido" className="page">
      <Link className="back" to="/app/perfil">
        <ArrowLeft size={16} aria-hidden /> Perfil
      </Link>
      <h1>Preferencias</h1>
      {query.isSuccess && query.data === null && (
        <>
          <Status>Todavía no configuraste tu hogar.</Status>
          <Link className="button button-primary" to="/app/onboarding">
            Empezar configuración
          </Link>
        </>
      )}
      {query.isSuccess && query.data && (
        <EditPreferences initial={query.data} />
      )}
      {!query.isSuccess && <Loading query={query} />}
    </main>
  );
}
function EditPreferences({ initial }: { initial: Preferences }) {
  const form = usePreferencesForm(initial);
  const save = useSavePreferences();
  const [saved, setSaved] = useState<null | { restrictionsChanged: boolean }>(
    null,
  );
  return (
    <FormProvider {...form}>
      <form
        className="stack"
        noValidate
        onSubmit={form.handleSubmit((values) => {
          setSaved(null);
          save.mutate(toRequest(values, initial.revision), {
            onSuccess: (result) => {
              form.reset(toForm(result.preferences));
              setSaved({ restrictionsChanged: result.restrictionsChanged });
            },
          });
        })}
      >
        <section className="card" aria-labelledby="sec-hogar">
          <h2 id="sec-hogar">Tu hogar</h2>
          <HouseholdSection />
        </section>
        <section className="card" aria-labelledby="sec-restricciones">
          <h2 id="sec-restricciones">Alergias e intolerancias</h2>
          <RestrictionsSection />
        </section>
        <section className="card" aria-labelledby="sec-gustos">
          <h2 id="sec-gustos">Tus gustos</h2>
          <IngredientsSection />
        </section>
        <section className="card" aria-labelledby="sec-rutina">
          <h2 id="sec-rutina">Tu rutina</h2>
          <RoutineSection />
        </section>
        {save.isError && (
          <Status tone="error">{saveErrorMessage(save.error)}</Status>
        )}
        {saved && (
          <Status tone="success">
            {saved.restrictionsChanged
              ? 'Guardamos tus cambios. Como cambiaron tus restricciones, vamos a revisar tus menús contra ellas.'
              : 'Guardamos tus cambios. Tus menús existentes no se modifican.'}
          </Status>
        )}
        <div className="actions sticky-actions">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Guardando…' : 'Guardar cambios'}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
