import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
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
// IndexedDB en memoria: jsdom no la implementa. Respeta la regla de un titular.
const saved = vi.hoisted(() => ({ value: null as null | { userId: string } }));
vi.mock('@/features/offline/store', async (original) => ({
  ...(await original<typeof import('../src/features/offline/store')>()),
  saveSnapshot: vi.fn(async (s: { userId: string }) => {
    saved.value = s;
  }),
  loadSnapshot: vi.fn(async (userId: string) =>
    saved.value?.userId === userId ? saved.value : null,
  ),
  purgeOffline: vi.fn(async (keep?: string) => {
    if (saved.value?.userId !== keep) saved.value = null;
  }),
}));

import { App } from '../src/app';
import { SessionProvider } from '../src/features/auth/session';
import { purgeOffline, saveSnapshot } from '../src/features/offline/store';
import { offerUpdateForTest } from '../src/pwa/register';
import { AppNotices } from '../src/layouts/app-layout';

const snapshot = (overrides = {}) => ({
  format: 1,
  userId: 'u1',
  downloadedAt: new Date().toISOString(),
  plan: {
    id: 'p1',
    startDate: '2027-03-01',
    days: 7,
    people: 2,
    revision: 3,
    restrictionsOutdated: false,
    items: [
      {
        date: '2027-03-01',
        slot: 'LUNCH',
        status: 'PLANNED',
        servings: 2,
        versionId: 'v1',
        title: 'Arroz con papa',
        compatible: true,
      },
      {
        date: '2027-03-01',
        slot: 'DINNER',
        status: 'AWAY',
        servings: 2,
        versionId: null,
        title: null,
        compatible: null,
      },
    ],
  },
  shopping: {
    planId: 'p1',
    planRevision: 3,
    months: ['2027-03'],
    categories: [{ code: 'almacen', label: 'Almacén' }],
    month: null,
    planStatus: 'ACTIVE',
    period: 'plan',
    week: null,
    show: 'all',
    weeks: [{ index: 0, from: '2027-03-01', to: '2027-03-07' }],
    title: 'Lista de compras',
    subtitle: 'Menú completo: del 1 de marzo al 7 de marzo',
    sections: [
      {
        category: 'almacen',
        label: 'Almacén',
        rows: [
          {
            ingredientId: 'arroz-largo-fino',
            name: 'Arroz largo fino',
            unit: 'G',
            state: 'RAW',
            week: null,
            perishable: false,
            ediblePortionOnly: false,
            required: '1200',
            purchased: '1000',
            pending: '200',
            requiredText: '1,2 kg',
            purchasedText: '1 kg',
            pendingText: '200 g',
          },
        ],
      },
    ],
  },
  recipes: [
    {
      versionId: 'v1',
      title: 'Arroz con papa',
      servings: 2,
      lines: [{ name: 'Papa', quantity: '0.25', unit: 'KG', state: 'RAW' }],
      steps: ['Hervir la papa.'],
    },
  ],
  ...overrides,
});
const me = {
  id: 'u1',
  role: 'USER',
  timeZone: 'America/Argentina/Cordoba',
  createdAt: '2026-11-28T00:00:00.000Z',
  onboardingCompleted: true,
  hasNutritionGoals: false,
};
let requests: string[];
function api(offline = false) {
  requests = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: Request) => {
      const url = new URL(input.url);
      const key = input.method + ' ' + url.pathname.replace('/api/v1', '');
      requests.push(key);
      if (offline) throw new TypeError('Failed to fetch');
      if (key === 'GET /me') return Response.json(me);
      if (key === 'GET /me/offline') return Response.json(snapshot());
      return Response.json(
        { code: 'NOT_FOUND', message: 'x', requestId: 'r' },
        { status: 404 },
      );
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
const setOnline = (value: boolean) =>
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(value);

beforeEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
  saved.value = null;
  localStorage.clear();
});

describe('lectura sin conexión (F8.2)', () => {
  test('descarga menú, compras y recetas y las muestra sólo para leer', async () => {
    api();
    show('/app/sin-conexion');
    fireEvent.click(
      await screen.findByRole('button', {
        name: /Descargar para usar sin conexión/,
      }),
    );
    expect(await screen.findByText(/Listo: podés consultar/)).toBeVisible();
    expect(saveSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1' }),
    );
    expect(screen.getByRole('heading', { name: 'Menú' })).toBeVisible();
    expect(screen.getByText('Faltan 200 g de 1,2 kg')).toBeVisible();
    expect(screen.getByText('Fuera de casa')).toBeVisible();
    expect(screen.getByText('Papa: 0,25 kg')).toBeInTheDocument();
    expect(
      screen.getByText(/Sin conexión no verificamos cambios/),
    ).toBeVisible();
    // Nada que modifique datos.
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(
      screen.getByRole('button', { name: /Actualizar descarga/ }),
    ).toBeEnabled();
  });

  test('AC-019: sin red, la app ofrece lo descargado y bloquea la descarga', async () => {
    saved.value = snapshot();
    setOnline(false);
    api(true);
    show('/app');
    fireEvent.click(
      await screen.findByRole('link', { name: 'Ver lo descargado' }),
    );
    expect(
      await screen.findByText('Arroz con papa', { selector: 'a' }),
    ).toBeVisible();
    expect(
      screen.getByText(/Estás sin conexión. Esto es lo último/),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: /Actualizar descarga/ }),
    ).toBeDisabled();
    expect(requests.filter((r) => r === 'GET /me/offline')).toEqual([]);
  });

  test('una descarga vencida o con restricciones cambiadas se advierte', async () => {
    saved.value = snapshot({
      downloadedAt: new Date(Date.now() - 8 * 86_400_000).toISOString(),
      plan: { ...snapshot().plan, restrictionsOutdated: true },
    });
    api();
    show('/app/sin-conexion');
    expect(await screen.findByText(/más de 7 días y venció/)).toBeVisible();
    expect(screen.getByText(/Tus restricciones cambiaron/)).toBeVisible();
  });

  test('la descarga de otra cuenta se purga al entrar y no se muestra', async () => {
    saved.value = snapshot({ userId: 'otra' });
    api();
    show('/app/sin-conexion');
    expect(
      await screen.findByText(/Todavía no descargaste tu menú/),
    ).toBeVisible();
    await waitFor(() => expect(purgeOffline).toHaveBeenCalledWith('u1'));
    expect(saved.value).toBeNull();
  });

  test('sin red y con el token sin renovar, la sesión guardada sigue leyendo su descarga', async () => {
    auth.getSession.mockResolvedValueOnce({ data: { session: null } } as never);
    localStorage.setItem(
      'sb-127-auth-token',
      JSON.stringify({ user: { id: 'u1' } }),
    );
    saved.value = snapshot();
    setOnline(false);
    api(true);
    show('/app/sin-conexion');
    expect(
      await screen.findByText('Arroz con papa', { selector: 'a' }),
    ).toBeVisible();
    expect(purgeOffline).not.toHaveBeenCalledWith();
  });

  test('sin ninguna sesión en el dispositivo se borra lo descargado', async () => {
    auth.getSession.mockResolvedValueOnce({ data: { session: null } } as never);
    saved.value = snapshot();
    api();
    show('/app/sin-conexion');
    expect(
      await screen.findByText(/Ingresá con tu cuenta para ver/),
    ).toBeVisible();
    await waitFor(() => expect(purgeOffline).toHaveBeenCalledWith());
    expect(saved.value).toBeNull();
  });

  test('AC-020: cerrar sesión borra la descarga del dispositivo', async () => {
    saved.value = snapshot();
    api();
    show('/app/perfil/cuenta');
    fireEvent.click(
      await screen.findByRole('button', { name: /Cerrar sesión/ }),
    );
    await waitFor(() => expect(purgeOffline).toHaveBeenCalledWith());
    expect(saved.value).toBeNull();
  });
});

describe('actualización de la app (F8.1)', () => {
  test('avisa de una versión nueva y la activa al confirmar', async () => {
    const worker = { postMessage: vi.fn() } as unknown as ServiceWorker;
    render(
      <MemoryRouter>
        <AppNotices />
      </MemoryRouter>,
    );
    expect(screen.queryByText(/versión nueva/)).toBeNull();
    act(() => offerUpdateForTest(worker));
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(worker.postMessage).toHaveBeenCalledWith('SKIP_WAITING');
    act(() => offerUpdateForTest(null));
  });
});
