import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// Doble de Supabase Auth exclusivo de pruebas.
const auth = vi.hoisted(() => {
  type Listener = (event: string, session: unknown) => void;
  const listeners = new Set<Listener>();
  const state = {
    session: null as null | { user: { id: string }; access_token: string },
  };
  return {
    state,
    getSession: vi.fn(async () => ({ data: { session: state.session } })),
    onAuthStateChange: (cb: Listener) => {
      listeners.add(cb);
      return {
        data: { subscription: { unsubscribe: () => listeners.delete(cb) } },
      };
    },
    signInWithOAuth: vi.fn(async () => ({ error: null })),
    signOut: vi.fn(async () => {
      state.session = null;
      listeners.forEach((cb) => cb('SIGNED_OUT', null));
      return { error: null };
    }),
  };
});
vi.mock('@/lib/supabase', () => ({ supabase: { auth } }));

import { App } from '../src/app';
import { SessionProvider, safeReturn } from '../src/features/auth/session';

type Handler = (
  body: unknown,
) => [number, unknown] | Promise<[number, unknown]>;
let routes: Record<string, Handler>;
let calls: { key: string; body: unknown; auth: string | null }[];
function api(handlers: Record<string, Handler>) {
  routes = handlers;
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const key = input.method + ' ' + url.pathname.replace('/api/v1', '');
      const text = await input.text();
      const body = text ? JSON.parse(text) : undefined;
      calls.push({ key, body, auth: input.headers.get('Authorization') });
      const handler = routes[key] ?? routes[key.split('?')[0]!];
      if (!handler)
        return Response.json(
          { code: 'NOT_FOUND', message: 'x' },
          { status: 404 },
        );
      const [status, payload] = await handler(body);
      return status === 204
        ? new Response(null, { status })
        : Response.json(payload, { status });
    }),
  );
}
const error = (
  status: number,
  code: string,
  message = code,
): [number, unknown] => [status, { code, message, requestId: 'r' }];
const profile = (overrides = {}) => ({
  id: 'u1',
  role: 'USER',
  timeZone: 'America/Argentina/Cordoba',
  createdAt: '2026-11-28T00:00:00.000Z',
  onboardingCompleted: false,
  hasNutritionGoals: false,
  ...overrides,
});
const allergens = [
  { code: 'gluten', label: 'Cereales con gluten (TACC)' },
  { code: 'mani', label: 'Maní' },
];
const groups = [{ code: 'pescado', label: 'Pescado' }];
const ingredients = {
  items: [
    {
      id: 'morron-rojo',
      name: 'Morrón rojo',
      form: 'FRESH',
      shoppingCategory: 'verduleria',
      perishability: 'PERISHABLE',
      available: true,
      aliases: ['Pimiento rojo'],
      evidence: { allergens: [], dietClass: 'VEGAN', complete: true, gaps: [] },
    },
  ],
  nextCursor: null,
};
const savedPreferences = {
  people: 3,
  diet: 'VEGETARIAN',
  minRepeatDays: 7,
  preset: 'BALANCED',
  weights: { taste: 1, nutrition: 1, shopping: 1 },
  ingredients: [{ ingredientId: 'morron-rojo', kind: 'REJECTED' }],
  restrictions: [{ allergen: 'mani', kind: 'ALLERGY' }],
  groupFrequencies: [],
  revision: 4,
  restrictionsRevision: 2,
  onboardingCompleted: true,
  updatedAt: '2026-11-28T00:00:00.000Z',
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
beforeEach(() => {
  auth.state.session = { user: { id: 'u1' }, access_token: 'token-u1' };
  vi.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('ingreso y admisión', () => {
  test('una ruta privada sin sesión lleva al ingreso con Google', async () => {
    auth.state.session = null;
    api({});
    show('/app/perfil');
    const button = await screen.findByRole('button', {
      name: 'Ingresar con Google',
    });
    fireEvent.click(button);
    await waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalled());
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/auth/callback' },
    });
    expect(sessionStorage.getItem('menutina:return-to')).toBe('/app/perfil');
  });

  test('sólo acepta retornos internos de la app', () => {
    expect(safeReturn('/app/perfil?x=1')).toBe('/app/perfil?x=1');
    for (const value of [
      '//evil.test',
      'https://evil.test',
      '/beta',
      '/apple',
      null,
    ])
      expect(safeReturn(value)).toBe('/app');
  });

  test('una identidad nueva consume su invitación y empieza el onboarding', async () => {
    let admitted = false;
    api({
      'GET /me': () =>
        admitted ? [200, profile()] : error(403, 'NOT_ADMITTED'),
      'POST /admission': () => {
        admitted = true;
        return [200, { id: 'u1', role: 'USER' }];
      },
    });
    show('/app');
    expect(
      await screen.findByRole('heading', { name: 'Configurá tu hogar' }),
    ).toBeVisible();
    expect(calls.map((c) => c.key)).toEqual([
      'GET /me',
      'POST /admission',
      'GET /me',
    ]);
    expect(calls.every((c) => c.auth === 'Bearer token-u1')).toBe(true);
  });

  test.each([
    ['INVITATION_REQUIRED', 'No encontramos una invitación vigente'],
    ['INVITATION_EXPIRED', 'Tu invitación venció'],
  ])(
    'sin invitación válida (%s) informa y permite salir',
    async (code, text) => {
      api({
        'GET /me': () => error(403, 'NOT_ADMITTED'),
        'POST /admission': () => error(403, code),
      });
      show('/app');
      expect(await screen.findByText(new RegExp(text))).toBeVisible();
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
      expect(
        await screen.findByRole('heading', { name: 'Ingresar' }),
      ).toBeVisible();
      expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
    },
  );

  test('cerrar sesión borra los datos privados del dispositivo (AC-020)', async () => {
    localStorage.setItem('sb-127-auth-token', '{"secreto":true}');
    localStorage.setItem('preferencia-publica', '1');
    api({ 'GET /me': () => [200, profile({ onboardingCompleted: true })] });
    show('/app/perfil/cuenta');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Cerrar sesión' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Ingresar' }),
    ).toBeVisible();
    expect(client.getQueryCache().getAll()).toHaveLength(0);
    expect(localStorage.getItem('sb-127-auth-token')).toBeNull();
    expect(localStorage.getItem('preferencia-publica')).toBe('1');
  });
});

describe('onboarding y preferencias', () => {
  test('recorre los pasos y guarda restricciones y gustos una sola vez', async () => {
    let saved: unknown;
    api({
      'GET /me': () => [200, profile()],
      'GET /me/preferences': () => error(404, 'PREFERENCES_NOT_SET'),
      'GET /allergens': () => [200, allergens],
      'GET /recipe-groups': () => [200, groups],
      'GET /ingredients': () => [200, ingredients],
      'PUT /me/preferences': (body) => {
        saved = body;
        return [
          200,
          { preferences: savedPreferences, restrictionsChanged: true },
        ];
      },
    });
    show('/app/onboarding');
    expect(
      await screen.findByRole('heading', { name: 'Tu hogar' }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Una persona más' }));
    fireEvent.click(screen.getByLabelText('Vegetariana'));
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }));

    expect(
      await screen.findByRole('heading', { name: 'Alergias e intolerancias' }),
    ).toHaveFocus();
    fireEvent.change(await screen.findByLabelText('Maní'), {
      target: { value: 'ALLERGY' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }));

    await screen.findByRole('heading', { name: 'Tus gustos' });
    fireEvent.change(
      await screen.findByLabelText('Preferencia para Morrón rojo'),
      {
        target: { value: 'REJECTED' },
      },
    );
    expect(
      screen.getByRole('button', { name: 'Quitar Morrón rojo' }),
    ).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }));

    await screen.findByRole('heading', { name: 'Tu rutina' });
    expect(calls.some((c) => c.key === 'PUT /me/preferences')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /Guardar y terminar/ }));
    expect(
      await screen.findByText(/guardamos la configuración de tu hogar/),
    ).toBeVisible();
    expect(saved).toEqual({
      expectedRevision: null,
      completeOnboarding: true,
      people: 3,
      diet: 'VEGETARIAN',
      minRepeatDays: 7,
      preset: 'BALANCED',
      ingredients: [{ ingredientId: 'morron-rojo', kind: 'REJECTED' }],
      restrictions: [{ allergen: 'mani', kind: 'ALLERGY' }],
      groupFrequencies: [],
    });
  });

  test('valida frecuencias que exceden la semana antes de enviar', async () => {
    api({
      'GET /me': () => [200, profile()],
      'GET /me/preferences': () => error(404, 'PREFERENCES_NOT_SET'),
      'GET /allergens': () => [200, allergens],
      'GET /recipe-groups': () => [
        200,
        [
          ...groups,
          { code: 'pollo', label: 'Pollo' },
          { code: 'cerdo', label: 'Cerdo' },
        ],
      ],
      'GET /ingredients': () => [200, ingredients],
    });
    show('/app/onboarding');
    for (const name of ['Tu hogar', 'Alergias e intolerancias', 'Tus gustos']) {
      await screen.findByRole('heading', { name });
      fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }));
    }
    await screen.findByRole('heading', { name: 'Tu rutina' });
    for (const label of ['Pescado', 'Pollo', 'Cerdo'])
      fireEvent.change(await screen.findByLabelText(label), {
        target: { value: '7' },
      });
    fireEvent.click(screen.getByRole('button', { name: /Guardar y terminar/ }));
    expect(await screen.findByText(/suman más que los 14/)).toBeVisible();
    expect(calls.some((c) => c.key === 'PUT /me/preferences')).toBe(false);
  });

  test('una revisión desactualizada muestra el conflicto sin perder lo editado', async () => {
    api({
      'GET /me': () => [200, profile({ onboardingCompleted: true })],
      'GET /me/preferences': () => [200, savedPreferences],
      'GET /allergens': () => [200, allergens],
      'GET /recipe-groups': () => [200, groups],
      'GET /ingredients': () => [200, ingredients],
      'PUT /me/preferences': () => error(409, 'REVISION_CONFLICT'),
    });
    show('/app/perfil/preferencias');
    const people = await screen.findByLabelText('¿Cuántas personas comen?');
    expect(people).toHaveValue(3);
    fireEvent.click(screen.getByRole('button', { name: 'Una persona más' }));
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(await screen.findByText(/cambiaron en otra sesión/)).toBeVisible();
    expect(
      calls.find((c) => c.key === 'PUT /me/preferences')?.body,
    ).toMatchObject({
      expectedRevision: 4,
      people: 4,
    });
    expect(people).toHaveValue(4);
  });
});

describe('objetivos y cuenta', () => {
  test('valida objetivos extremos y muestra el cálculo del servidor', async () => {
    let body: unknown;
    api({
      'GET /me': () => [200, profile({ onboardingCompleted: true })],
      'GET /me/nutrition-goals': () => error(404, 'GOALS_NOT_SET'),
      'PUT /me/nutrition-goals': (b) => {
        body = b;
        return [
          200,
          {
            kcal: 2000,
            proteinG: 120.5,
            carbsG: null,
            fatG: null,
            coveragePct: 60,
            lunchSharePct: 50,
            revision: 1,
            updatedAt: '2026-11-28T00:00:00.000Z',
            perMeal: {
              lunch: {
                kcal: '600',
                proteinG: '36.16',
                carbsG: null,
                fatG: null,
              },
              dinner: {
                kcal: '600',
                proteinG: '36.16',
                carbsG: null,
                fatG: null,
              },
            },
            energy: null,
          },
        ];
      },
    });
    show('/app/perfil/nutricion');
    const kcal = await screen.findByLabelText(/Calorías/);
    fireEvent.change(kcal, { target: { value: '900' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar objetivos' }));
    expect(
      await screen.findByText('Ingresá un valor entre 1200 y 4000.'),
    ).toBeVisible();
    expect(body).toBeUndefined();
    fireEvent.change(kcal, { target: { value: '2000' } });
    fireEvent.change(screen.getByLabelText(/Proteínas/), {
      target: { value: '120,5' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar objetivos' }));
    const table = await screen.findByRole('table');
    expect(body).toEqual({
      expectedRevision: null,
      kcal: 2000,
      proteinG: 120.5,
      carbsG: null,
      fatG: null,
      coveragePct: 60,
      lunchSharePct: 50,
    });
    const kcalRow = within(table).getByRole('row', { name: /Calorías/ });
    expect(within(kcalRow).getAllByText('600')).toHaveLength(2);
    expect(within(table).getAllByText('36,2')).toHaveLength(2);
  });

  test('eliminar la cuenta exige reingreso reciente y luego cierra la sesión', async () => {
    let fresh = false;
    api({
      'GET /me': () => [200, profile({ onboardingCompleted: true })],
      'DELETE /me': () =>
        fresh
          ? [200, { status: 'COMPLETED' }]
          : error(403, 'REAUTHENTICATION_REQUIRED'),
    });
    show('/app/perfil/cuenta');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Eliminar mi cuenta' }),
    );
    const confirm = screen.getByLabelText('Escribí ELIMINAR para confirmar');
    const submit = screen.getByRole('button', {
      name: 'Eliminar definitivamente',
    });
    expect(submit).toBeDisabled();
    fireEvent.change(confirm, { target: { value: 'ELIMINAR' } });
    fireEvent.click(submit);
    fireEvent.click(
      await screen.findByRole('button', {
        name: 'Volver a ingresar con Google',
      }),
    );
    await waitFor(() => expect(auth.signInWithOAuth).toHaveBeenCalled());
    expect(sessionStorage.getItem('menutina:return-to')).toBe(
      '/app/perfil/cuenta?eliminar=1',
    );
    fresh = true;
    fireEvent.click(
      screen.getByRole('button', { name: 'Eliminar definitivamente' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'Cuenta eliminada' }),
    ).toBeVisible();
    expect(auth.signOut).toHaveBeenCalled();
    expect(calls.filter((c) => c.key === 'DELETE /me').at(-1)?.body).toEqual({
      confirm: 'ELIMINAR',
    });
  });
});
