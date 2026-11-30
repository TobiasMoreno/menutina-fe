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

type Handler = (body: unknown, url: URL) => [number, unknown, string?];
let calls: { key: string; body: unknown; url: URL }[];
function api(routes: Record<string, Handler>) {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const key = input.method + ' ' + url.pathname.replace('/api/v1', '');
      const text = await input.text();
      const body = text ? JSON.parse(text) : undefined;
      calls.push({ key, body, url });
      const handler = routes[key];
      if (!handler)
        return Response.json(
          { code: 'NOT_FOUND', message: 'x', requestId: 'r' },
          { status: 404 },
        );
      const [status, payload, type] = handler(body, url);
      if (status === 204) return new Response(null, { status });
      if (type)
        return new Response(payload as string, {
          status,
          headers: { 'content-type': type },
        });
      return Response.json(payload, { status });
    }),
  );
}
const me = (): [number, unknown] => [
  200,
  {
    id: 'u1',
    role: 'USER',
    timeZone: 'America/Argentina/Cordoba',
    createdAt: '2026-11-28T00:00:00.000Z',
    onboardingCompleted: true,
    hasNutritionGoals: false,
  },
];
const row = (overrides = {}) => ({
  ingredientId: 'arroz-largo-fino',
  name: 'Arroz largo fino',
  unit: 'G',
  state: 'RAW',
  week: 0,
  perishable: false,
  ediblePortionOnly: false,
  required: '1200',
  purchased: '1000',
  pending: '200',
  requiredText: '1,2 kg',
  purchasedText: '1 kg',
  pendingText: '200 g',
  ...overrides,
});
const list = (overrides = {}) => ({
  planRevision: 2,
  months: ['2027-03'],
  categories: [
    { code: 'almacen', label: 'Almacén' },
    { code: 'verduleria', label: 'Verdulería' },
  ],
  planId: 'p1',
  planStatus: 'ACTIVE',
  period: 'week',
  week: 0,
  show: 'pending',
  weeks: [
    { index: 0, from: '2027-03-01', to: '2027-03-07' },
    { index: 1, from: '2027-03-08', to: '2027-03-14' },
  ],
  title: 'Lista de compras',
  subtitle: 'Semana 1: del 1 de marzo al 7 de marzo',
  sections: [
    { category: 'almacen', label: 'Almacén', rows: [row()] },
    {
      category: 'verduleria',
      label: 'Verdulería',
      rows: [
        row({
          ingredientId: 'papa',
          name: 'Papa',
          perishable: true,
          required: '500',
          purchased: '0',
          pending: '500',
          requiredText: '500 g',
          purchasedText: '0 g',
          pendingText: '500 g',
          ediblePortionOnly: true,
        }),
      ],
    },
  ],
  ...overrides,
});
const activePlan = { id: 'p1', status: 'ACTIVE', items: [] };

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

describe('compras (F7)', () => {
  test('sin menú activo explica cómo obtener la lista', async () => {
    api({
      'GET /me': me,
      'GET /meal-plans/active': () => [
        404,
        { code: 'NO_ACTIVE_PLAN', message: 'x', requestId: 'r' },
      ],
    });
    show('/app/compras');
    expect(await screen.findByText(/se arma con tu menú activo/)).toBeVisible();
  });

  test('muestra rubros, pendientes y la diferencia cuando subió lo requerido', async () => {
    api({
      'GET /me': me,
      'GET /meal-plans/active': () => [200, activePlan],
      'GET /meal-plans/p1/shopping-list': () => [200, list()],
    });
    show('/app/compras');
    expect(
      await screen.findByRole('heading', { name: 'Almacén' }),
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Verdulería' })).toBeVisible();
    expect(
      screen.getByText('Ya compraste 1 kg; faltan 200 g de 1,2 kg.'),
    ).toBeVisible();
    expect(
      screen.getByText(/porción comestible, sumá desperdicio/),
    ).toBeVisible();
  });

  test('marcar comprado fija el requerido de la semana; en todo el menú reparte', async () => {
    api({
      'GET /me': me,
      'GET /meal-plans/active': () => [200, activePlan],
      'GET /meal-plans/p1/shopping-list': (_, url) => [
        200,
        url.searchParams.get('period') === 'plan'
          ? list({
              period: 'plan',
              week: null,
              sections: [
                {
                  category: 'almacen',
                  label: 'Almacén',
                  rows: [row({ week: null, purchased: '0', pending: '1200' })],
                },
              ],
            })
          : list(),
      ],
      'PUT /meal-plans/p1/purchases': () => [204, null],
    });
    show('/app/compras');
    fireEvent.click(await screen.findByLabelText(/Papa/));
    await waitFor(() =>
      expect(
        calls.find((c) => c.key === 'PUT /meal-plans/p1/purchases')?.body,
      ).toEqual({
        expectedRevision: 2,
        entries: [
          {
            ingredientId: 'papa',
            unit: 'G',
            state: 'RAW',
            week: 0,
            expectedPurchased: '0',
            purchased: '500',
          },
        ],
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Todo el menú' }));
    // Mientras llega la lista nueva, la anterior no se puede marcar.
    expect(screen.getByLabelText(/Arroz largo fino/)).toBeDisabled();
    await waitFor(() => expect(screen.queryByText(/Ya compraste/)).toBeNull());
    fireEvent.click(await screen.findByLabelText(/Arroz largo fino/));
    await waitFor(() =>
      expect(
        calls.filter((c) => c.key === 'PUT /meal-plans/p1/purchases')[1]?.body,
      ).toEqual({
        expectedRevision: 2,
        entries: [
          {
            ingredientId: 'arroz-largo-fino',
            unit: 'G',
            state: 'RAW',
            week: null,
            expectedPurchased: '0',
            purchased: '1200',
          },
        ],
      }),
    );
  });

  test('editar la compra del mes conserva el rubro y acepta coma decimal', async () => {
    api({
      'GET /me': me,
      'GET /meal-plans/active': () => [200, activePlan],
      'GET /meal-plans/p1/shopping-list': (_, url) => [
        200,
        list({
          period: url.searchParams.get('period'),
          month: url.searchParams.get('month'),
        }),
      ],
      'PUT /meal-plans/p1/purchases': () => [204, null],
    });
    show('/app/compras');
    fireEvent.click(
      await screen.findByRole('button', { name: /marzo de 2027/i }),
    );
    fireEvent.change(screen.getByLabelText('Rubro'), {
      target: { value: 'almacen' },
    });
    await waitFor(() =>
      expect(
        calls.some(
          (c) =>
            c.url.searchParams.get('category') === 'almacen' &&
            c.url.searchParams.get('month') === '2027-03',
        ),
      ).toBe(true),
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Compré otra cantidad de Arroz/ }),
    );
    fireEvent.change(screen.getByLabelText('Compré (g)'), {
      target: { value: '350,5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    await waitFor(() =>
      expect(calls.find((c) => c.key.startsWith('PUT'))?.body).toMatchObject({
        entries: [{ month: '2027-03', week: 0, purchased: '350.5' }],
      }),
    );
  });
  test('copia el texto del servidor y, sin portapapeles, lo muestra para copiar', async () => {
    const text =
      '*Lista de compras*\nSemana 1\n\n*Almacén*\n• Arroz largo fino: 200 g';
    api({
      'GET /me': me,
      'GET /meal-plans/active': () => [200, activePlan],
      'GET /meal-plans/p1/shopping-list': () => [200, list()],
      'GET /meal-plans/p1/shopping-list/text': () => [200, text, 'text/plain'],
    });
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    show('/app/compras');
    fireEvent.click(
      await screen.findByRole('button', { name: /Copiar para WhatsApp/ }),
    );
    expect(await screen.findByText(/Copiamos la lista/)).toBeVisible();
    expect(writeText).toHaveBeenCalledWith(text);
    expect(
      calls.find((c) => c.key.endsWith('/text'))?.url.searchParams.get('week'),
    ).toBe('0');

    writeText.mockRejectedValueOnce(new Error('denegado'));
    fireEvent.click(
      screen.getByRole('button', { name: /Copiar para WhatsApp/ }),
    );
    expect(
      await screen.findByLabelText('Copiá el texto de la lista'),
    ).toHaveValue(text);
  });
});
