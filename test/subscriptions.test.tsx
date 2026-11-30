import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, test, vi } from 'vitest';

// Doble de Supabase Auth exclusivo de pruebas.
const auth = vi.hoisted(() => ({
  getSession: vi.fn(async () => ({
    data: { session: { user: { id: 'u1' }, access_token: 'token-u1' } },
  })),
  onAuthStateChange: () => ({
    data: { subscription: { unsubscribe: () => undefined } },
  }),
  signInWithOAuth: vi.fn(),
  signOut: vi.fn(async () => ({ error: null })),
}));
vi.mock('@/lib/supabase', () => ({ supabase: { auth } }));

import { App } from '../src/app';
import { SessionProvider } from '../src/features/auth/session';

const free = { maxPlanDays: 7, maxPrivateRecipes: 15, planCopies: false };
const premium = { maxPlanDays: 30, maxPrivateRecipes: 200, planCopies: true };
const plans = [
  { code: 'FREE', version: 1, name: 'Free', entitlements: free },
  { code: 'PREMIUM', version: 1, name: 'Premium', entitlements: premium },
];
const subscription = (code = 'FREE', source = 'DEFAULT', beta = true) => ({
  plan: plans.find((p) => p.code === code),
  source,
  since: source === 'DEFAULT' ? null : '2027-03-01T12:00:00.000Z',
  beta: { active: beta, until: null },
  effectiveFrom: beta ? 'BETA' : 'PLAN',
  effective: beta || code === 'PREMIUM' ? premium : free,
});
type Handler = (body: unknown) => [number, unknown];
let calls: { key: string; body: unknown }[];
function api(routes: Record<string, Handler>, role = 'USER') {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const key = input.method + ' ' + url.pathname.replace('/api/v1', '');
      const text = await input.text();
      const body = text ? JSON.parse(text) : undefined;
      calls.push({ key, body });
      const all: Record<string, Handler> = {
        'GET /me': () => [
          200,
          {
            id: 'u1',
            role,
            timeZone: 'America/Argentina/Cordoba',
            createdAt: '2026-11-28T00:00:00.000Z',
            onboardingCompleted: true,
            hasNutritionGoals: false,
          },
        ],
        'GET /subscriptions/plans': () => [200, plans],
        ...routes,
      };
      const handler = all[key];
      if (!handler)
        return Response.json(
          { code: 'NOT_FOUND', message: 'x', requestId: 'r' },
          { status: 404 },
        );
      const [status, payload] = handler(body);
      return Response.json(payload, { status });
    }),
  );
}
function show(route: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <MemoryRouter initialEntries={[route]}>
          <App />
        </MemoryRouter>
      </SessionProvider>
    </QueryClientProvider>,
  );
}
beforeEach(() => vi.clearAllMocks());

describe('planes (F8.3/F8.4)', () => {
  test('compara planes, explica la beta y simula Premium con confirmación', async () => {
    api({
      'GET /me/subscription': () => [200, subscription()],
      'POST /me/subscription/simulate': () => [
        200,
        { ...subscription('PREMIUM', 'SIMULATED'), changed: true },
      ],
    });
    show('/app/perfil/plan');
    expect(
      await screen.findByText(/Durante la beta privada tenés todas/),
    ).toBeVisible();
    const table = screen.getByRole('table');
    const row = (name: string) =>
      within(table)
        .getByRole('rowheader', { name })
        .closest('tr') as HTMLElement;
    expect(
      within(row('Duración máxima del menú'))
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['7 días', '30 días']);
    expect(
      within(row('Alergias, restricciones y revalidación del menú'))
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['Incluido', 'Incluido']);

    fireEvent.click(screen.getByRole('button', { name: 'Simular Premium' }));
    expect(screen.getByText(/no hay cobros/)).toBeVisible();
    expect(calls.some((c) => c.key.startsWith('POST'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(
      await screen.findByText('Listo: ahora tenés Premium (simulado).'),
    ).toBeVisible();
    expect(calls.find((c) => c.key.startsWith('POST'))?.body).toEqual({
      planCode: 'PREMIUM',
    });
    expect(screen.getByRole('heading', { name: 'Premium' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Simular Free' })).toBeVisible();
  });

  test('un plan asignado por administración explica por qué no se simula', async () => {
    api({
      'GET /me/subscription': () => [
        200,
        subscription('PREMIUM', 'ADMIN', false),
      ],
      'POST /me/subscription/simulate': () => [
        409,
        {
          code: 'ASSIGNED_BY_ADMIN',
          message:
            'Tu plan lo asignó administración. Pedí el cambio por ese medio.',
          requestId: 'r',
        },
      ],
    });
    show('/app/perfil/plan');
    expect(
      await screen.findByText(/Asignado por administración desde/),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Simular Free' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    expect(
      await screen.findByText(/Tu plan lo asignó administración/),
    ).toBeVisible();
  });

  test('administración valida el ID, asigna y ve las asignaciones vigentes', async () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    api(
      {
        'GET /admin/subscriptions': () => [
          200,
          {
            items: [
              {
                userId: id,
                planCode: 'PREMIUM',
                planVersion: 1,
                source: 'ADMIN',
                actorId: 'u1',
                startsAt: '2027-03-01T12:00:00.000Z',
              },
            ],
            nextCursor: null,
          },
        ],
        ['PUT /admin/subscriptions/' + id]: () => [
          200,
          { ...subscription('PREMIUM', 'ADMIN'), changed: true },
        ],
      },
      'ADMIN',
    );
    show('/app/admin/planes');
    expect(await screen.findByText(id)).toBeVisible();
    const input = screen.getByLabelText('ID de la persona');
    fireEvent.change(input, { target: { value: 'no-es-un-id' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar asignación' }));
    expect(screen.getByText(/identificador completo/)).toBeVisible();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(calls.some((c) => c.key.startsWith('PUT'))).toBe(false);
    fireEvent.change(input, { target: { value: ' ' + id + ' ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar asignación' }));
    expect(
      await screen.findByText('Asignación guardada: Premium.'),
    ).toBeVisible();
    expect(calls.find((c) => c.key.startsWith('PUT'))?.body).toEqual({
      planCode: 'PREMIUM',
    });
  });

  test('una persona sin rol de administración no ve la asignación', async () => {
    api({});
    show('/app/admin/planes');
    expect(
      await screen.findByText(/exclusiva de administración/),
    ).toBeVisible();
    expect(calls.some((c) => c.key === 'GET /admin/subscriptions')).toBe(false);
  });
});
