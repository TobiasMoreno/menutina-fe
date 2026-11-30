import { useId, useState, type FormEvent } from 'react';
import { isApiError } from '@/api/client';
import { Button } from '@/components/ui/button';
import { Status } from '@/components/ui/status';
import {
  sourceLabels,
  useAssign,
  useAssignments,
  usePlans,
  useSimulate,
  useSubscription,
  type CommercialPlan,
} from './queries';

const dateText = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium' });
const yes = (value: boolean) => (value ? 'Sí' : 'No');
/** Funciones que nunca dependen del plan (BUSINESS_RULES.md). */
const alwaysIncluded = [
  'Alergias, restricciones y revalidación del menú',
  'Lista de compras, PDF y texto para WhatsApp',
  'Lectura sin conexión',
  'Exportar y eliminar tus datos',
];

function Comparison({ plans }: { plans: CommercialPlan[] }) {
  const rows: [string, (p: CommercialPlan) => string][] = [
    ['Duración máxima del menú', (p) => p.entitlements.maxPlanDays + ' días'],
    ['Recetas propias', (p) => String(p.entitlements.maxPrivateRecipes)],
    ['Copiar un menú a otra fecha', (p) => yes(p.entitlements.planCopies)],
  ];
  return (
    <div className="table-wrap">
      <table className="compare">
        <caption className="sr-only">Comparación de planes</caption>
        <thead>
          <tr>
            <th scope="col">Función</th>
            {plans.map((p) => (
              <th scope="col" key={p.code}>
                {p.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {plans.map((p) => (
                <td key={p.code}>{value(p)}</td>
              ))}
            </tr>
          ))}
          {alwaysIncluded.map((label) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {plans.map((p) => (
                <td key={p.code}>Incluido</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Comparar planes y simular un cambio, sin cobros (F8.4). */
export function SubscriptionPage() {
  const plans = usePlans();
  const mine = useSubscription();
  const simulate = useSimulate();
  const [confirming, setConfirming] = useState<CommercialPlan | null>(null);
  const current = mine.data;
  return (
    <main id="contenido" className="page">
      <h1>Tu plan</h1>
      {(plans.isPending || mine.isPending) && <Status>Cargando planes…</Status>}
      {(plans.isError || mine.isError) && (
        <Status tone="error">No pudimos cargar los planes.</Status>
      )}
      {current && (
        <section className="card stack" aria-labelledby="plan-actual">
          <h2 id="plan-actual">{current.plan.name}</h2>
          <p className="hint">
            {sourceLabels[current.source]}
            {current.since &&
              ' desde el ' + dateText.format(new Date(current.since))}
            .
          </p>
          {current.beta.active && (
            <Status tone="success">
              Durante la beta privada tenés todas las funciones de Premium, sin
              costo. Los límites técnicos de uso siguen aplicando.
            </Status>
          )}
          <p className="hint">
            Hoy podés planificar hasta {current.effective.maxPlanDays} días y
            guardar {current.effective.maxPrivateRecipes} recetas propias
            {current.effective.planCopies ? ', y copiar menús' : ''}.
          </p>
        </section>
      )}
      {plans.data && (
        <section className="stack" aria-labelledby="comparar">
          <h2 id="comparar">Comparar planes</h2>
          <Comparison plans={plans.data} />
          <p className="hint">
            Los precios todavía no están definidos. Podés simular un cambio para
            probarlo: no se cobra nada ni se piden datos de pago.
          </p>
          {current && (
            <div className="actions">
              {plans.data
                .filter((p) => p.code !== current.plan.code)
                .map((p) => (
                  <Button
                    key={p.code}
                    variant="secondary"
                    disabled={simulate.isPending}
                    onClick={() => {
                      simulate.reset();
                      setConfirming(p);
                    }}
                  >
                    Simular {p.name}
                  </Button>
                ))}
            </div>
          )}
          {confirming && (
            <div
              className="card stack"
              role="group"
              aria-labelledby="confirmar-plan"
            >
              <h3 id="confirmar-plan">¿Simular {confirming.name}?</h3>
              <p>
                Es una simulación: no hay cobros. Podés volver a cambiar cuando
                quieras.
              </p>
              <div className="actions">
                <Button
                  disabled={simulate.isPending}
                  onClick={() =>
                    simulate.mutate(confirming.code, {
                      onSuccess: () => setConfirming(null),
                    })
                  }
                >
                  Confirmar
                </Button>
                <Button variant="secondary" onClick={() => setConfirming(null)}>
                  Cancelar
                </Button>
              </div>
            </div>
          )}
          {simulate.isSuccess && (
            <Status tone="success">
              Listo: ahora tenés {simulate.data.plan.name} (simulado).
            </Status>
          )}
          {simulate.isError && (
            <Status tone="error">
              {isApiError(simulate.error)
                ? simulate.error.message
                : 'No pudimos cambiar el plan.'}
            </Status>
          )}
        </section>
      )}
    </main>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Asignaciones vigentes y cambio auditado de plan (F8.4). */
export function AdminSubscriptionsPage() {
  const plans = usePlans();
  const list = useAssignments();
  const assign = useAssign();
  const id = useId();
  const [userId, setUserId] = useState('');
  const [planCode, setPlanCode] = useState('PREMIUM');
  const [invalid, setInvalid] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = userId.trim();
    if (!UUID.test(trimmed)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    assign.mutate({ userId: trimmed, planCode: planCode || null });
  };
  const items = list.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <main id="contenido" className="page">
      <h1>Planes asignados</h1>
      <form className="card stack" onSubmit={submit} noValidate>
        <h2>Asignar un plan</h2>
        <div className="field">
          <label htmlFor={id + '-user'}>ID de la persona</label>
          <input
            id={id + '-user'}
            value={userId}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={invalid}
            aria-describedby={invalid ? id + '-user-error' : undefined}
            onChange={(e) => setUserId(e.target.value)}
          />
          {invalid && (
            <p id={id + '-user-error'} className="field-error">
              Pegá el identificador completo (UUID).
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor={id + '-plan'}>Plan</label>
          <select
            id={id + '-plan'}
            value={planCode}
            onChange={(e) => setPlanCode(e.target.value)}
          >
            {plans.data?.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
            <option value="">Volver al plan inicial</option>
          </select>
        </div>
        <p className="hint">
          Queda registrado en la auditoría. No cambia roles ni invitaciones y la
          persona no puede deshacerlo con una simulación.
        </p>
        <div className="actions">
          <Button type="submit" disabled={assign.isPending}>
            Guardar asignación
          </Button>
        </div>
        {assign.isSuccess && (
          <Status tone="success">
            {assign.data.changed
              ? 'Asignación guardada: ' + assign.data.plan.name + '.'
              : 'La persona ya tenía ese plan.'}
          </Status>
        )}
        {assign.isError && (
          <Status tone="error">
            {isApiError(assign.error)
              ? assign.error.message
              : 'No pudimos guardar la asignación.'}
          </Status>
        )}
      </form>
      <section className="stack" aria-labelledby="vigentes">
        <h2 id="vigentes">Asignaciones vigentes</h2>
        {list.isPending && <Status>Cargando…</Status>}
        {list.isError && (
          <Status tone="error">No pudimos cargar las asignaciones.</Status>
        )}
        {list.isSuccess && items.length === 0 && (
          <Status>
            Nadie tiene un plan asignado: todas las cuentas usan Free.
          </Status>
        )}
        {items.length > 0 && (
          <div className="table-wrap">
            <table className="compare">
              <thead>
                <tr>
                  <th scope="col">Persona</th>
                  <th scope="col">Plan</th>
                  <th scope="col">Origen</th>
                  <th scope="col">Desde</th>
                </tr>
              </thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.userId}>
                    <th scope="row">
                      <code className="id-code">{a.userId}</code>
                    </th>
                    <td>
                      {plans.data?.find((p) => p.code === a.planCode)?.name ??
                        a.planCode}
                    </td>
                    <td>{sourceLabels[a.source]}</td>
                    <td>{dateText.format(new Date(a.startsAt))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {list.hasNextPage && (
          <Button
            variant="secondary"
            disabled={list.isFetchingNextPage}
            onClick={() => void list.fetchNextPage()}
          >
            Ver más
          </Button>
        )}
      </section>
    </main>
  );
}
