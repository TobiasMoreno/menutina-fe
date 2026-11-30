import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

type Reply = [number, unknown] | 'NETWORK';
type Handler = (body: unknown) => Reply | Promise<Reply>;
let calls: { key: string; body: unknown; idempotency: string | null }[];
function api(routes: Record<string, Handler>) {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const key = input.method + ' ' + url.pathname.replace('/api/v1', '');
      const text = await input.text();
      calls.push({
        key,
        body: text ? JSON.parse(text) : undefined,
        idempotency: input.headers.get('Idempotency-Key'),
      });
      const handler = routes[key];
      if (!handler)
        return Response.json(
          { code: 'NOT_FOUND', message: 'x', requestId: 'r' },
          { status: 404 },
        );
      const reply = await handler(text ? JSON.parse(text) : undefined);
      if (reply === 'NETWORK') throw new TypeError('Failed to fetch');
      return Response.json(reply[1], { status: reply[0] });
    }),
  );
}
const base: Record<string, Handler> = {
  'GET /me': () => [
    200,
    {
      id: 'u1',
      role: 'USER',
      timeZone: 'America/Argentina/Cordoba',
      createdAt: '2026-11-28T00:00:00.000Z',
      onboardingCompleted: true,
      hasNutritionGoals: true,
    },
  ],
  'GET /me/preferences': () => [
    200,
    {
      people: 3,
      diet: 'VEGETARIAN',
      minRepeatDays: 7,
      preset: 'BALANCED',
      weights: { taste: 1, nutrition: 1, shopping: 1 },
      ingredients: [],
      restrictions: [],
      groupFrequencies: [],
      revision: 4,
      restrictionsRevision: 2,
      onboardingCompleted: true,
      updatedAt: '2026-11-28T00:00:00.000Z',
    },
  ],
  'GET /meal-plans': () => [200, { items: [], nextCursor: null }],
  'GET /meal-plans/active': () => [
    404,
    { code: 'NO_ACTIVE_PLAN', message: 'x', requestId: 'r' },
  ],
  'GET /recipe-groups': () => [
    200,
    [{ code: 'vegetariana', label: 'Vegetarianas' }],
  ],
};
const plan = {
  id: 'p1',
  status: 'PROPOSED',
  startDate: '2027-03-01',
  days: 7,
  people: 3,
  preset: 'BALANCED',
  weights: { taste: 1, nutrition: 1, shopping: 1 },
  seed: 99,
  algorithmVersion: 'greedy-v1',
  preferencesRevision: 4,
  restrictionsRevision: 2,
  filledCount: 1,
  unfilledCount: 13,
  createdAt: '2026-11-29T00:00:00.000Z',
  revision: 1,
  activatedAt: null,
  archivedAt: null,
  sourcePlanId: null,
  counts: { planned: 1, unfilled: 13, removed: 0, away: 0, incompatible: 0 },
  dayTotals: [
    {
      date: '2027-03-01',
      meals: 1,
      totals: { KCAL: null, PROTEIN: '25', CARBS: null, FAT: null },
    },
  ],
  restrictionsOutdated: false,
  exclusions: {
    candidates: 5,
    eligible: 1,
    reasons: { ALLERGEN: 3, DIET: 1 },
  },
  items: [
    {
      id: 'i1',
      date: '2027-03-01',
      slot: 'LUNCH',
      status: 'PLANNED',
      recipe: {
        recipeId: 'r1',
        versionId: 'v1',
        version: 1,
        title: 'Guiso de lentejas',
        group: 'vegetariana',
      },
      servings: 3,
      reason: null,
      manual: false,
      compatible: true,
      incompatibleReasons: [],
      perServing: { KCAL: null, PROTEIN: '25', CARBS: null, FAT: null },
      score: {
        taste: 0.5,
        nutrition: 0,
        shopping: 0,
        total: 0.17,
        deviations: { KCAL: null, PROTEIN: '-4.5' },
        unknown: ['KCAL'],
      },
    },
    {
      id: 'i2',
      date: '2027-03-01',
      slot: 'DINNER',
      status: 'UNFILLED',
      recipe: null,
      servings: null,
      reason: 'REPEAT_INTERVAL',
      score: null,
      manual: false,
      compatible: null,
      incompatibleReasons: [],
      perServing: null,
    },
  ],
};

let client: QueryClient;
function show(route: string) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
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

describe('menú (F4)', () => {
  test('genera con revisión vista y reintenta con la misma clave tras un corte', async () => {
    let attempts = 0;
    api({
      ...base,
      'POST /meal-plans': () => (++attempts === 1 ? 'NETWORK' : [201, plan]),
      'GET /meal-plans/p1': () => [200, plan],
    });
    show('/app/menu');
    fireEvent.click(await screen.findByLabelText(/14 días/));
    fireEvent.click(screen.getByRole('button', { name: /Generar menú/ }));
    expect(
      await screen.findByText(/No pudimos conectar con Menutina/),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Generar menú/ }));
    expect(
      await screen.findByRole('heading', { name: 'Propuesta de menú' }),
    ).toBeVisible();
    const posts = calls.filter((c) => c.key === 'POST /meal-plans');
    expect(posts).toHaveLength(2);
    expect(posts[0]?.idempotency).toMatch(/^[0-9a-f-]{36}$/);
    expect(posts[1]?.idempotency).toBe(posts[0]?.idempotency);
    expect(posts[0]?.body).toMatchObject({
      days: 14,
      people: 3,
      preferencesRevision: 4,
    });
  });

  test('una revisión desactualizada pide recargar', async () => {
    api({
      ...base,
      'POST /meal-plans': () => [
        409,
        { code: 'REVISION_CONFLICT', message: 'x', requestId: 'r' },
      ],
    });
    show('/app/menu');
    fireEvent.click(
      await screen.findByRole('button', { name: /Generar menú/ }),
    );
    expect(await screen.findByText(/Tus preferencias cambiaron/)).toBeVisible();
  });

  test('la propuesta explica huecos, exclusiones y aportes desconocidos (AC-017, AC-025)', async () => {
    api({ ...base, 'GET /meal-plans/p1': () => [200, plan] });
    show('/app/menu/p1');
    expect(
      await screen.findByText(/Quedaron 13 turnos sin asignar/),
    ).toBeVisible();
    expect(
      screen.getByText('3 recetas contienen alérgenos que declaraste'),
    ).toBeVisible();
    expect(
      screen.getByText(/todas las recetas aptas se repetirían/),
    ).toBeVisible();
    expect(
      screen.getByRole('link', { name: 'Guiso de lentejas' }),
    ).toHaveAttribute('href', '/app/recetas/r1');
    fireEvent.click(screen.getByText('Por qué esta receta'));
    expect(screen.getByText('Energía: aporte desconocido')).toBeVisible();
    expect(
      screen.getByText(/Proteínas: -4,5 g respecto de tu objetivo/),
    ).toBeVisible();
    await waitFor(() => expect(screen.getByText(/semilla 99/)).toBeVisible());
  });
});

describe('menú activo y edición (F6)', () => {
  const editable = (overrides = {}) => ({
    ...plan,
    status: 'ACTIVE',
    activatedAt: '2026-11-29T00:00:00.000Z',
    unfilledCount: 1,
    counts: { planned: 1, unfilled: 1, removed: 0, away: 0, incompatible: 0 },
    ...overrides,
  });

  test('activar un parcial exige confirmarlo y envía el activo visto', async () => {
    let activated: unknown;
    api({
      ...base,
      'GET /meal-plans/p1': () => [200, plan],
      'GET /meal-plans/active': () => [
        200,
        { ...plan, id: 'p0', status: 'ACTIVE' },
      ],
      'POST /meal-plans/p1/activate': (body) => {
        activated = body;
        return [200, { ...plan, status: 'ACTIVE' }];
      },
    });
    show('/app/menu/p1');
    const button = await screen.findByRole('button', {
      name: 'Reemplazar y activar',
    });
    expect(button).toBeDisabled();
    expect(screen.getByText(/Reemplaza tu menú activo/)).toBeVisible();
    fireEvent.click(screen.getByLabelText(/Lo activo igual con 13 turnos/));
    fireEvent.click(button);
    await waitFor(() =>
      expect(activated).toEqual({
        expectedActivePlanId: 'p0',
        confirmPartial: true,
      }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Tu menú' }),
    ).toBeVisible();
  });

  test('editar envía la revisión vista; un conflicto ofrece recargar (AC-022)', async () => {
    let attempt = 0;
    api({
      ...base,
      'GET /meal-plans/p1': () => [200, editable()],
      'PATCH /meal-plans/p1/items/i1': () =>
        ++attempt === 1
          ? [
              200,
              editable({
                revision: 2,
                counts: { ...editable().counts, planned: 0, away: 1 },
              }),
            ]
          : [
              409,
              { code: 'PLAN_REVISION_CONFLICT', message: 'x', requestId: 'r' },
            ],
    });
    show('/app/menu/p1');
    fireEvent.change(await screen.findByLabelText('Porciones'), {
      target: { value: '6' },
    });
    await waitFor(() =>
      expect(
        calls.find((c) => c.key === 'PATCH /meal-plans/p1/items/i1')?.body,
      ).toEqual({
        expectedRevision: 1,
        servings: 6,
      }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /Comer afuera: Almuerzo/ }),
    );
    expect(
      await screen.findByText(/El menú cambió en otra sesión/),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Recargar' })).toBeVisible();
    const patches = calls.filter(
      (c) => c.key === 'PATCH /meal-plans/p1/items/i1',
    );
    expect(patches[1]?.body).toEqual({ expectedRevision: 2, status: 'AWAY' });
  });

  test('AC-023: una comida incompatible se marca con motivo y alternativas compatibles', async () => {
    const incompatible = editable({
      counts: { planned: 1, unfilled: 1, removed: 0, away: 0, incompatible: 1 },
      items: [
        {
          ...plan.items[0],
          compatible: false,
          incompatibleReasons: ['ALLERGEN'],
        },
        plan.items[1],
      ],
    });
    api({
      ...base,
      'GET /meal-plans/p1': () => [200, incompatible],
      'GET /meal-plans/p1/items/i1/alternatives': () => [
        200,
        [
          {
            versionId: 'v9',
            recipeId: 'r9',
            title: 'Tarta de acelga',
            group: 'vegetariana',
            score: {
              taste: 1,
              nutrition: null,
              shopping: 0,
              total: 0.5,
              deviations: {},
              unknown: [],
            },
          },
        ],
      ],
      'PATCH /meal-plans/p1/items/i1': () => [200, editable()],
    });
    show('/app/menu/p1');
    expect(
      await screen.findByText(/una comida ya no es compatible/),
    ).toBeVisible();
    expect(
      screen.getByText(/contiene un alérgeno que declaraste/),
    ).toBeVisible();
    fireEvent.click(
      screen.getByRole('button', { name: /Reemplazar Almuerzo/ }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Elegir Tarta de acelga' }),
    );
    await waitFor(() =>
      expect(
        calls.find((c) => c.key === 'PATCH /meal-plans/p1/items/i1')?.body,
      ).toEqual({ expectedRevision: 1, recipeVersionId: 'v9' }),
    );
  });

  test('la vista mensual lista cada día con sus comidas como texto', async () => {
    api({ ...base, 'GET /meal-plans/p1': () => [200, editable()] });
    show('/app/menu/p1');
    fireEvent.click(await screen.findByRole('button', { name: 'Mes' }));
    const month = screen.getByRole('list', { name: 'Mes completo' });
    expect(month).toHaveTextContent('Almuerzo: Guiso de lentejas');
    expect(month).toHaveTextContent('Cena: Sin asignar');
  });
});
