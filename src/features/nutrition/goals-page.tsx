import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, isApiError, unwrap, type Schemas } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import { useUserId } from '@/features/auth/session';
import { meKey } from '@/features/account/member';

type Goals = Schemas['GoalsDto'];
const goalsKey = (userId: string) =>
  ['user', userId, 'nutrition-goals'] as const;

/** Acepta coma decimal argentina. Vacío significa “sin objetivo”. */
const optionalNumber = (min: number, max: number, decimals: 0 | 1) =>
  z
    .string()
    .trim()
    .refine(
      (v) =>
        v === '' || (decimals === 0 ? /^\d+$/ : /^\d+(?:[.,]\d)?$/).test(v),
      decimals === 0 ? 'Ingresá un número entero.' : 'Usá hasta un decimal.',
    )
    .refine((v) => {
      if (v === '') return true;
      const n = Number(v.replace(',', '.'));
      return n >= min && n <= max;
    }, `Ingresá un valor entre ${min} y ${max}.`);
const schema = z
  .object({
    kcal: optionalNumber(1200, 4000, 0),
    proteinG: optionalNumber(0, 300, 1),
    carbsG: optionalNumber(0, 700, 1),
    fatG: optionalNumber(0, 250, 1),
    coveragePct: z.number().int().min(1).max(100),
    lunchSharePct: z.number().int().min(1).max(99),
  })
  .refine((v) => [v.kcal, v.proteinG, v.carbsG, v.fatG].some((x) => x !== ''), {
    message: 'Completá al menos un objetivo o eliminá la configuración.',
    path: ['kcal'],
  });
type Form = z.infer<typeof schema>;
const asText = (n: number | null) =>
  n === null ? '' : String(n).replace('.', ',');
const asNumber = (s: string) =>
  s.trim() === '' ? null : Number(s.replace(',', '.'));
const formatNumber = (value: string | null, digits: number) =>
  value === null
    ? '—'
    : new Intl.NumberFormat('es-AR', { maximumFractionDigits: digits }).format(
        Number(value),
      );

export function GoalsPage() {
  const userId = useUserId();
  const query = useQuery({
    queryKey: goalsKey(userId),
    queryFn: async () => {
      try {
        return await unwrap(api.GET('/api/v1/me/nutrition-goals'));
      } catch (error) {
        if (isApiError(error, 'GOALS_NOT_SET')) return null;
        throw error;
      }
    },
  });
  return (
    <main id="contenido" className="page">
      <Link className="back" to="/app/perfil">
        <ArrowLeft size={16} aria-hidden /> Perfil
      </Link>
      <h1>Objetivos nutricionales</h1>
      <p className="lead">
        Opcionales. Sirven para orientar tu menú; no son una indicación médica.
        Si tenés una condición de salud, consultá con un profesional.
      </p>
      {query.isPending && <Status>Cargando tus objetivos…</Status>}
      {query.isError && (
        <Status tone="error">No pudimos cargar tus objetivos.</Status>
      )}
      {query.isSuccess && <GoalsForm current={query.data} />}
    </main>
  );
}

function GoalsForm({ current }: { current: Goals | null }) {
  const userId = useUserId();
  const client = useQueryClient();
  const [message, setMessage] = useState<string | null>(null);
  const form = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: {
      kcal: asText(current?.kcal ?? null),
      proteinG: asText(current?.proteinG ?? null),
      carbsG: asText(current?.carbsG ?? null),
      fatG: asText(current?.fatG ?? null),
      coveragePct: current?.coveragePct ?? 60,
      lunchSharePct: current?.lunchSharePct ?? 50,
    },
  });
  const after = (data: Goals | null, text: string) => {
    client.setQueryData(goalsKey(userId), data);
    void client.invalidateQueries({ queryKey: meKey(userId) });
    setMessage(text);
  };
  const save = useMutation({
    mutationFn: (body: Schemas['SaveGoalsDto']) =>
      unwrap(api.PUT('/api/v1/me/nutrition-goals', { body })),
    onSuccess: (data) => after(data, 'Guardamos tus objetivos.'),
  });
  const remove = useMutation({
    mutationFn: () => unwrap(api.DELETE('/api/v1/me/nutrition-goals')),
    onSuccess: () => {
      form.reset({
        kcal: '',
        proteinG: '',
        carbsG: '',
        fatG: '',
        coveragePct: 60,
        lunchSharePct: 50,
      });
      after(
        null,
        'Eliminaste tus objetivos. Tu menú se arma sin metas nutricionales.',
      );
    },
  });
  const share = form.watch('lunchSharePct');
  const ids = {
    kcal: useId(),
    proteinG: useId(),
    carbsG: useId(),
    fatG: useId(),
    coverage: useId(),
    share: useId(),
  };
  const error = save.error ?? remove.error;
  const numberField = (
    name: 'kcal' | 'proteinG' | 'carbsG' | 'fatG',
    label: string,
    unit: string,
  ) => {
    const fieldError = form.formState.errors[name]?.message;
    return (
      <div className="field">
        <label htmlFor={ids[name]}>
          {label} <span className="hint">({unit} por día)</span>
        </label>
        <input
          id={ids[name]}
          inputMode={name === 'kcal' ? 'numeric' : 'decimal'}
          autoComplete="off"
          aria-invalid={Boolean(fieldError)}
          aria-describedby={fieldError ? ids[name] + '-error' : undefined}
          {...form.register(name)}
        />
        {fieldError && (
          <p id={ids[name] + '-error'} className="field-error" role="alert">
            {fieldError}
          </p>
        )}
      </div>
    );
  };
  return (
    <form
      className="stack"
      noValidate
      onSubmit={form.handleSubmit((values) => {
        setMessage(null);
        save.mutate({
          expectedRevision: current?.revision ?? null,
          kcal: asNumber(values.kcal),
          proteinG: asNumber(values.proteinG),
          carbsG: asNumber(values.carbsG),
          fatG: asNumber(values.fatG),
          coveragePct: values.coveragePct,
          lunchSharePct: values.lunchSharePct,
        });
      })}
    >
      <section className="card stack" aria-labelledby="goals-daily">
        <h2 id="goals-daily">Objetivo diario</h2>
        <div className="grid-2">
          {numberField('kcal', 'Calorías', 'kcal')}
          {numberField('proteinG', 'Proteínas', 'g')}
          {numberField('carbsG', 'Carbohidratos', 'g')}
          {numberField('fatG', 'Grasas', 'g')}
        </div>
      </section>
      <section className="card stack" aria-labelledby="goals-share">
        <h2 id="goals-share">Almuerzo y cena</h2>
        <p className="hint">
          Menutina planifica sólo almuerzo y cena. Indicá qué parte de tu día
          cubren.
        </p>
        <div className="field">
          <label htmlFor={ids.coverage}>Cobertura del día (%)</label>
          <input
            id={ids.coverage}
            type="number"
            min={1}
            max={100}
            {...form.register('coveragePct', { valueAsNumber: true })}
          />
        </div>
        <div className="field">
          <label htmlFor={ids.share}>
            Almuerzo {share}% · Cena{' '}
            {100 - (Number.isFinite(share) ? share : 0)}%
          </label>
          <input
            id={ids.share}
            type="range"
            min={1}
            max={99}
            {...form.register('lunchSharePct', { valueAsNumber: true })}
          />
        </div>
      </section>
      {current && (
        <section className="card stack" aria-labelledby="goals-result">
          <h2 id="goals-result">Por persona en cada comida</h2>
          <table className="targets">
            <thead>
              <tr>
                <th scope="col">Nutriente</th>
                <th scope="col">Almuerzo</th>
                <th scope="col">Cena</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['kcal', 'Calorías (kcal)', 0],
                  ['proteinG', 'Proteínas (g)', 1],
                  ['carbsG', 'Carbohidratos (g)', 1],
                  ['fatG', 'Grasas (g)', 1],
                ] as const
              ).map(([key, label, digits]) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  <td>{formatNumber(current.perMeal.lunch[key], digits)}</td>
                  <td>{formatNumber(current.perMeal.dinner[key], digits)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {current.energy && !current.energy.consistent && (
            <Status>
              Tus macronutrientes suman unas{' '}
              {formatNumber(String(current.energy.macroKcal), 0)} kcal, distinto
              de tu objetivo de calorías. Podés guardarlo igual.
            </Status>
          )}
        </section>
      )}
      {error && (
        <Status tone="error">
          {isApiError(error, 'REVISION_CONFLICT')
            ? 'Tus objetivos cambiaron en otra sesión. Recargá antes de guardar.'
            : isApiError(error)
              ? error.message
              : 'No pudimos guardar.'}
        </Status>
      )}
      {message && <Status tone="success">{message}</Status>}
      <div className="actions">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? 'Guardando…' : 'Guardar objetivos'}
        </Button>
        {current && (
          <Button
            variant="secondary"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Quitar objetivos
          </Button>
        )}
      </div>
      <p className="hint">
        El cálculo automático a partir de edad, peso y altura todavía no está
        disponible: espera una revisión profesional.
      </p>
    </form>
  );
}
