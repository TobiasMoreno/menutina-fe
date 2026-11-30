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

type Handler = (
  body: unknown,
  url: URL,
) => [number, unknown] | Promise<[number, unknown]>;
let calls: { key: string; body: unknown; url: URL }[];
function api(routes: Record<string, Handler>) {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const key = input.method + ' ' + url.pathname.replace('/api/v1', '');
      const text = input.headers.get('content-type')?.includes('json')
        ? await input.text()
        : '';
      const body = text ? JSON.parse(text) : undefined;
      calls.push({ key, body, url });
      const handler = routes[key];
      if (!handler)
        return Response.json(
          { code: 'NOT_FOUND', message: 'x', requestId: 'r' },
          { status: 404 },
        );
      const [status, payload] = await handler(body, url);
      return status === 204
        ? new Response(null, { status })
        : Response.json(payload, { status });
    }),
  );
}
const profile = (role = 'USER') => ({
  id: 'u1',
  role,
  timeZone: 'America/Argentina/Cordoba',
  createdAt: '2026-11-28T00:00:00.000Z',
  onboardingCompleted: true,
  hasNutritionGoals: false,
});
const base = {
  'GET /allergens': (): [number, unknown] => [
    200,
    [
      { code: 'huevo', label: 'Huevo' },
      { code: 'gluten', label: 'Cereales con gluten (TACC)' },
    ],
  ],
  'GET /recipe-groups': (): [number, unknown] => [
    200,
    [
      { code: 'pollo', label: 'Pollo' },
      { code: 'tartas_tortillas', label: 'Tartas y tortillas' },
    ],
  ],
};
const complete = {
  allergens: ['huevo'],
  dietClass: 'VEGETARIAN',
  complete: true,
  gaps: [],
};
const unknownNutrient = (ids: string[]) => ({
  total: null,
  perServing: null,
  missing: ids.map((ingredientId) => ({ ingredientId, reason: 'NO_VALUE' })),
});
const detail = (overrides = {}) => ({
  id: 'r1',
  visibility: 'PRIVATE',
  origin: 'USER',
  owned: true,
  favorite: false,
  history: [1, 2],
  version: {
    version: 2,
    title: 'Tortilla de papas',
    description: 'Jugosa.',
    steps: ['Freír las papas.', 'Mezclar con huevo y cuajar.'],
    servings: 4,
    group: 'tartas_tortillas',
    tags: ['clásica'],
    createdAt: '2026-11-29T00:00:00.000Z',
    imageId: null,
    lines: [
      {
        ingredientId: 'papa',
        ingredientName: 'Papa',
        available: true,
        quantity: '1.5',
        unit: 'KG',
        state: 'RAW',
        note: 'en cubos',
      },
      {
        ingredientId: 'huevo',
        ingredientName: 'Huevo',
        available: true,
        quantity: '6',
        unit: 'UNIT',
        state: 'RAW',
        note: null,
      },
    ],
  },
  evaluation: {
    evidence: complete,
    nutrition: {
      kcal: { total: '2400', perServing: '600', missing: [] },
      protein: unknownNutrient(['huevo']),
      carbs: unknownNutrient(['papa']),
      fat: unknownNutrient(['huevo', 'papa']),
    },
    unavailable: [],
  },
  ...overrides,
});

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

describe('recetas', () => {
  test('lista el catálogo con alérgenos y evidencia, y cambia a las propias', async () => {
    api({
      ...base,
      'GET /me': () => [200, profile()],
      'GET /recipes': (_, url) => [
        200,
        {
          items:
            url.searchParams.get('scope') === 'mine'
              ? [
                  {
                    id: 'r1',
                    visibility: 'PRIVATE',
                    favorite: true,
                    version: 2,
                    title: 'Tortilla de papas',
                    group: 'tartas_tortillas',
                    servings: 4,
                    tags: [],
                    evidence: complete,
                  },
                ]
              : [
                  {
                    id: 'r9',
                    visibility: 'CATALOG',
                    favorite: false,
                    version: 1,
                    title: 'Pollo al disco',
                    group: 'pollo',
                    servings: 6,
                    tags: [],
                    evidence: {
                      allergens: [],
                      dietClass: null,
                      complete: false,
                      gaps: [{ kind: 'UNREVIEWED', ingredientIds: ['x'] }],
                    },
                  },
                ],
          nextCursor: null,
        },
      ],
    });
    show('/app/recetas');
    const catalogItem = await screen.findByRole('link', {
      name: /Pollo al disco/,
    });
    expect(catalogItem).toHaveTextContent('Pollo · 6 porciones');
    expect(catalogItem).toHaveTextContent('Evidencia incompleta');
    fireEvent.click(screen.getByRole('link', { name: 'Mías' }));
    const mine = await screen.findByRole('link', { name: /Tortilla de papas/ });
    expect(mine).toHaveTextContent('Contiene Huevo');
    expect(screen.getByLabelText('Favorita')).toBeInTheDocument();
    expect(
      calls
        .filter((c) => c.key === 'GET /recipes')
        .map((c) => c.url.searchParams.get('scope')),
    ).toEqual(['catalog', 'mine']);
  });

  test('el detalle muestra cantidades con coma, faltantes nutricionales y marca favorita', async () => {
    let favorite = false;
    api({
      ...base,
      'GET /me': () => [200, profile()],
      'GET /recipes/r1': () => [200, detail({ favorite })],
      'PUT /favorites/r1': () => {
        favorite = true;
        return [204, null];
      },
    });
    show('/app/recetas/r1');
    expect(
      await screen.findByRole('heading', { name: 'Tortilla de papas' }),
    ).toBeVisible();
    expect(screen.getByText('1,5 kg')).toBeVisible();
    expect(screen.getByText('6 unidades')).toBeVisible();
    expect(await screen.findByText(/contiene Huevo/)).toBeVisible();
    expect(screen.getByText('Apta vegetariana')).toBeVisible();
    expect(screen.getByText('600 kcal')).toBeVisible();
    // Un dato faltante nunca se muestra como cero.
    expect(screen.getByText('Huevo: sin valor nutricional')).toBeVisible();
    expect(screen.queryByText(/^0 g$/)).toBeNull();
    expect(screen.getByRole('link', { name: /Versión 1/ })).toHaveAttribute(
      'href',
      '/app/recetas/r1/versiones/1',
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Marcar como favorita/ }),
    );
    expect(
      await screen.findByRole('button', { name: /Quitar de favoritas/ }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(calls.map((c) => c.key)).toContain('PUT /favorites/r1');
  });

  test('crear: busca ingredientes por alias y envía decimales exactos', async () => {
    let sent: unknown;
    api({
      ...base,
      'GET /me': () => [200, profile()],
      'GET /ingredients': () => [
        200,
        {
          items: [
            {
              id: 'morron-rojo',
              name: 'Morrón rojo',
              form: 'FRESH',
              shoppingCategory: 'verduleria',
              perishability: 'PERISHABLE',
              available: true,
              aliases: ['Pimiento rojo'],
              evidence: { ...complete, allergens: [], dietClass: 'VEGAN' },
            },
          ],
          nextCursor: null,
        },
      ],
      'POST /recipes': (body) => {
        sent = body;
        return [201, detail({ id: 'r7' })];
      },
      'GET /recipes/r7': () => [200, detail({ id: 'r7' })],
    });
    show('/app/recetas/nueva');
    fireEvent.change(await screen.findByLabelText('Título'), {
      target: { value: 'Morrones rellenos' },
    });
    fireEvent.change(screen.getByLabelText('Grupo principal'), {
      target: { value: 'tartas_tortillas' },
    });
    fireEvent.change(screen.getByLabelText(/Etiquetas/), {
      target: { value: 'horno, vianda' },
    });
    fireEvent.change(screen.getByLabelText('Agregar ingrediente'), {
      target: { value: 'pimiento' },
    });
    fireEvent.click(
      await screen.findByRole('button', { name: 'Agregar Morrón rojo' }),
    );
    fireEvent.change(screen.getByLabelText('Cantidad de Morrón rojo'), {
      target: { value: '0,4' },
    });
    fireEvent.change(screen.getByLabelText('Unidad de Morrón rojo'), {
      target: { value: 'KG' },
    });
    fireEvent.change(screen.getByLabelText('Paso 1'), {
      target: { value: 'Rellenar y hornear.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar receta' }));
    expect(
      await screen.findByRole('heading', { name: 'Tortilla de papas' }),
    ).toBeVisible();
    expect(sent).toEqual({
      title: 'Morrones rellenos',
      description: '',
      servings: 2,
      group: 'tartas_tortillas',
      tags: ['horno', 'vianda'],
      steps: ['Rellenar y hornear.'],
      lines: [
        {
          ingredientId: 'morron-rojo',
          quantity: '0.4',
          unit: 'KG',
          state: 'RAW',
          note: null,
        },
      ],
    });
  });

  test('crear sin ingredientes ni cantidad válida muestra errores sin enviar', async () => {
    api({ ...base, 'GET /me': () => [200, profile()] });
    show('/app/recetas/nueva');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Guardar receta' }),
    );
    expect(
      await screen.findByText('Agregá al menos un ingrediente.'),
    ).toBeVisible();
    expect(
      screen.getByText('El título debe tener al menos 3 caracteres.'),
    ).toBeVisible();
    expect(calls.some((c) => c.key === 'POST /recipes')).toBe(false);
  });

  test('editar con una versión desactualizada avisa y ofrece recargar (AC-022)', async () => {
    api({
      ...base,
      'GET /me': () => [200, profile()],
      'GET /recipes/r1': () => [200, detail()],
      'PUT /recipes/r1': () => [
        409,
        {
          code: 'VERSION_CONFLICT',
          message: 'La receta cambió.',
          requestId: 'r',
        },
      ],
    });
    show('/app/recetas/r1/editar');
    expect(await screen.findByText(/Guardar crea la versión 3/)).toBeVisible();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Guardar nueva versión' }),
    );
    expect(await screen.findByText(/cambió en otra sesión/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Recargar' })).toBeVisible();
    const put = calls.find((c) => c.key === 'PUT /recipes/r1');
    expect(put?.body).toMatchObject({
      expectedVersion: 2,
      lines: [
        { quantity: '1.5', unit: 'KG', note: 'en cubos' },
        { quantity: '6' },
      ],
    });
  });
});

describe('catálogo editorial', () => {
  const editorial = (status: string) => ({
    id: 'c1',
    publishedVersion: null,
    versions: [
      {
        version: 1,
        status,
        createdAt: '2026-11-29T00:00:00.000Z',
        imageId: null,
        events: [
          {
            fromStatus: null,
            toStatus: 'DRAFT',
            reason: null,
            actorId: 'u1',
            createdAt: '2026-11-29T00:00:00.000Z',
          },
        ],
      },
    ],
    latest: { ...detail().version, version: 1 },
    evaluation: detail().evaluation,
  });

  test('una persona sin rol de administración no accede', async () => {
    api({ ...base, 'GET /me': () => [200, profile()] });
    show('/app/admin/recetas');
    expect(
      await screen.findByText('Esta sección es exclusiva de administración.'),
    ).toBeVisible();
    expect(calls.some((c) => c.key === 'GET /admin/recipes')).toBe(false);
  });

  test('rechazar exige motivo y aprobar envía la transición', async () => {
    api({
      ...base,
      'GET /me': () => [200, profile('ADMIN')],
      'GET /admin/recipes/c1': () => [200, editorial('PENDING_REVIEW')],
      'POST /admin/recipes/c1/versions/1/transitions': () => [
        200,
        editorial('APPROVED'),
      ],
    });
    show('/app/admin/recetas/c1');
    const reject = await screen.findByRole('button', { name: 'Rechazar' });
    expect(reject).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Motivo/), {
      target: { value: 'Falta el horno.' },
    });
    expect(reject).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar' }));
    expect(await screen.findByText('Estado actualizado.')).toBeVisible();
    expect(
      await screen.findByRole('button', { name: 'Publicar' }),
    ).toBeVisible();
    await waitFor(() =>
      expect(calls.find((c) => c.key.endsWith('/transitions'))?.body).toEqual({
        action: 'APPROVE',
        reason: null,
      }),
    );
  });
});
