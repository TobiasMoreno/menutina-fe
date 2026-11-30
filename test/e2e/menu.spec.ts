import { test, expect, type Page } from '@playwright/test';

// Sesión sintética y API simulada: sin Google ni datos reales.
const session = {
  access_token: 'e2e-access-token',
  refresh_token: 'e2e-refresh-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: {
    id: '11111111-2222-4333-8444-555555555555',
    aud: 'authenticated',
    role: 'authenticated',
    app_metadata: { provider: 'google' },
    user_metadata: {},
    created_at: '2026-11-28T00:00:00.000Z',
  },
};
const titles = [
  'Guiso de lentejas',
  'Tarta de zapallitos',
  'Arroz con verduras',
];

async function mockApi(page: Page) {
  const state = {
    request: null as null | Record<string, unknown>,
    key: '',
    active: false,
    activation: null as unknown,
  };
  const json = (status: number, body: unknown) => ({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
  const plan = () => {
    const start = String(state.request?.startDate);
    const items = Array.from({ length: 14 }, (_, i) => {
      const date = new Date(Date.parse(start) + Math.floor(i / 2) * 86_400_000)
        .toISOString()
        .slice(0, 10);
      const filled = i < 6;
      return {
        id: 'i' + i,
        date,
        slot: i % 2 ? 'DINNER' : 'LUNCH',
        status: filled ? 'PLANNED' : 'UNFILLED',
        recipe: filled
          ? {
              recipeId: 'r' + (i % 3),
              versionId: 'v' + (i % 3),
              version: 1,
              title: titles[i % 3],
              group: 'vegetariana',
            }
          : null,
        servings: filled ? 2 : null,
        reason: filled ? null : 'REPEAT_INTERVAL',
        manual: false,
        compatible: filled ? true : null,
        incompatibleReasons: [],
        perServing: filled
          ? { KCAL: null, PROTEIN: null, CARBS: null, FAT: null }
          : null,
        score: filled
          ? {
              taste: 0.6,
              nutrition: null,
              shopping: 0.5,
              total: 0.55,
              deviations: {},
              unknown: [],
            }
          : null,
      };
    });
    return {
      id: 'p1',
      status: state.active ? 'ACTIVE' : 'PROPOSED',
      revision: state.active ? 2 : 1,
      activatedAt: state.active ? '2026-11-29T00:00:00.000Z' : null,
      archivedAt: null,
      sourcePlanId: null,
      counts: { planned: 6, unfilled: 8, removed: 0, away: 0, incompatible: 0 },
      dayTotals: [],
      restrictionsOutdated: false,
      startDate: start,
      days: 7,
      people: 2,
      preset: 'BALANCED',
      weights: { taste: 1, nutrition: 1, shopping: 1 },
      seed: 5,
      algorithmVersion: 'greedy-v1',
      preferencesRevision: 3,
      restrictionsRevision: 1,
      filledCount: 6,
      unfilledCount: 8,
      createdAt: '2026-11-29T00:00:00.000Z',
      exclusions: { candidates: 4, eligible: 3, reasons: { ALLERGEN: 1 } },
      items,
    };
  };
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    const key = request.method() + ' ' + path;
    switch (key) {
      case 'GET /me':
        return route.fulfill(
          json(200, {
            id: session.user.id,
            role: 'USER',
            timeZone: 'America/Argentina/Cordoba',
            createdAt: '2026-11-28T00:00:00.000Z',
            onboardingCompleted: true,
            hasNutritionGoals: false,
          }),
        );
      case 'GET /me/preferences':
        return route.fulfill(
          json(200, {
            people: 2,
            diet: 'OMNIVORE',
            minRepeatDays: 7,
            preset: 'BALANCED',
            weights: { taste: 1, nutrition: 1, shopping: 1 },
            ingredients: [],
            restrictions: [{ allergen: 'mani', kind: 'ALLERGY' }],
            groupFrequencies: [],
            revision: 3,
            restrictionsRevision: 1,
            onboardingCompleted: true,
            updatedAt: '2026-11-28T00:00:00.000Z',
          }),
        );
      case 'GET /recipe-groups':
        return route.fulfill(
          json(200, [{ code: 'vegetariana', label: 'Vegetarianas' }]),
        );
      case 'GET /meal-plans':
        return route.fulfill(json(200, { items: [], nextCursor: null }));
      case 'POST /meal-plans':
        state.request = request.postDataJSON();
        state.key = request.headers()['idempotency-key'] ?? '';
        return route.fulfill(json(201, plan()));
      case 'GET /meal-plans/p1':
        return route.fulfill(json(200, plan()));
      case 'GET /meal-plans/active':
        return route.fulfill(
          state.active
            ? json(200, plan())
            : json(404, {
                code: 'NO_ACTIVE_PLAN',
                message: 'x',
                requestId: 'r',
              }),
        );
      case 'POST /meal-plans/p1/activate':
        state.active = true;
        state.activation = request.postDataJSON();
        return route.fulfill(json(200, plan()));
      default:
        return route.fulfill(
          json(404, { code: 'NOT_FOUND', message: 'x', requestId: 'r' }),
        );
    }
  });
  return state;
}
const fitsViewport = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('genera una propuesta con teclado y muestra turnos sin asignar con su motivo', async ({
  page,
}) => {
  const state = await mockApi(page);
  await page.goto('/');
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    'sb-127-auth-token',
    JSON.stringify(session),
  ] as const);
  await page.goto('/app');
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Menú' })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Generar un menú' }),
  ).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);
  await page.getByRole('button', { name: /Generar menú/ }).focus();
  await page.keyboard.press('Enter');

  await expect(
    page.getByRole('heading', { name: 'Propuesta de menú' }),
  ).toBeVisible();
  await expect(page.getByText(/Quedaron 8 turnos sin asignar/)).toBeVisible();
  await expect(
    page.getByText(/todas las recetas aptas se repetirían/).first(),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Guiso de lentejas' }).first(),
  ).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);
  expect(state.request).toMatchObject({
    days: 7,
    people: 2,
    preferencesRevision: 3,
  });
  expect(state.key).toMatch(/^[0-9a-f-]{36}$/);

  // Activación de un parcial con confirmación explícita, sólo con teclado.
  await page.getByLabel(/Lo activo igual con 8 turnos/).check();
  await page.getByRole('button', { name: 'Activar menú' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Tu menú' })).toBeVisible();
  expect(state.activation).toEqual({
    expectedActivePlanId: null,
    confirmPartial: true,
  });
  await page.getByRole('button', { name: 'Mes' }).click();
  await expect(page.getByRole('list', { name: 'Mes completo' })).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);

  await page.getByRole('link', { name: 'Menú', exact: true }).first().click();
  await expect(
    page.getByRole('heading', { name: 'Tu menú activo' }),
  ).toBeVisible();
});
