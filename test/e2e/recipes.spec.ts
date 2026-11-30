import { test, expect, type Page } from '@playwright/test';

// Sesión sintética y API simulada con estado: sin Google, sin datos reales.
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
const evidence = {
  allergens: ['huevo'],
  dietClass: 'VEGETARIAN',
  complete: true,
  gaps: [],
};
const missing = (ingredientId: string) => ({
  total: null,
  perServing: null,
  missing: [{ ingredientId, reason: 'NO_VALUE' }],
});

async function mockApi(page: Page) {
  const state = { created: null as null | Record<string, unknown> };
  const json = (status: number, body: unknown) => ({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
  const detail = () => {
    const input = state.created as {
      title: string;
      servings: number;
      group: string;
      tags: string[];
      steps: string[];
      description: string;
      lines: { ingredientId: string; quantity: string; unit: string }[];
    };
    return {
      id: 'r1',
      visibility: 'PRIVATE',
      origin: 'USER',
      owned: true,
      favorite: false,
      history: [1],
      version: {
        version: 1,
        title: input.title,
        description: input.description,
        steps: input.steps,
        servings: input.servings,
        group: input.group,
        tags: input.tags,
        createdAt: '2026-11-29T00:00:00.000Z',
        imageId: null,
        lines: input.lines.map((l) => ({
          ...l,
          ingredientName: 'Huevo',
          available: true,
          state: 'RAW',
          note: null,
        })),
      },
      evaluation: {
        evidence,
        nutrition: {
          kcal: missing('huevo'),
          protein: missing('huevo'),
          carbs: missing('huevo'),
          fat: missing('huevo'),
        },
        unavailable: [],
      },
    };
  };
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const key = request.method() + ' ' + url.pathname.replace('/api/v1', '');
    if (request.headers().authorization !== 'Bearer e2e-access-token')
      return route.fulfill(
        json(401, { code: 'UNAUTHORIZED', message: 'x', requestId: 'r' }),
      );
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
      case 'GET /allergens':
        return route.fulfill(json(200, [{ code: 'huevo', label: 'Huevo' }]));
      case 'GET /recipe-groups':
        return route.fulfill(
          json(200, [
            { code: 'tartas_tortillas', label: 'Tartas y tortillas' },
          ]),
        );
      case 'GET /ingredients':
        return route.fulfill(
          json(200, {
            items: [
              {
                id: 'huevo',
                name: 'Huevo',
                form: 'FRESH',
                shoppingCategory: 'almacen',
                perishability: 'PERISHABLE',
                available: true,
                aliases: ['Huevos'],
                evidence,
              },
            ],
            nextCursor: null,
          }),
        );
      case 'GET /recipes':
        return route.fulfill(
          json(200, {
            items:
              state.created && url.searchParams.get('scope') === 'mine'
                ? [
                    {
                      id: 'r1',
                      visibility: 'PRIVATE',
                      favorite: false,
                      version: 1,
                      title: state.created.title,
                      group: 'tartas_tortillas',
                      servings: 2,
                      tags: [],
                      evidence,
                    },
                  ]
                : [],
            nextCursor: null,
          }),
        );
      case 'POST /recipes':
        state.created = request.postDataJSON();
        return route.fulfill(json(201, detail()));
      case 'GET /recipes/r1':
        return route.fulfill(json(200, detail()));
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

test('una persona carga una receta privada y ve su evidencia sin presumir ceros', async ({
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
    .getByRole('link', { name: 'Recetas' })
    .click();
  await expect(page.getByRole('heading', { name: 'Recetas' })).toBeVisible();
  await expect(
    page.getByText('Todavía no hay recetas publicadas en el catálogo.'),
  ).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);

  await page.getByRole('link', { name: 'Nueva receta' }).click();
  await expect(
    page.getByRole('heading', { name: 'Nueva receta' }),
  ).toBeVisible();
  await page.getByLabel('Título', { exact: true }).fill('Tortilla de verano');
  await page.getByLabel('Grupo principal').selectOption('tartas_tortillas');
  await page.getByLabel('Agregar ingrediente').fill('huevos');
  // Agregar con teclado.
  await page.getByRole('button', { name: 'Agregar Huevo' }).focus();
  await page.keyboard.press('Enter');
  await page.getByLabel('Cantidad de Huevo').fill('3');
  await page.getByLabel('Unidad de Huevo').selectOption('UNIT');
  await page
    .getByLabel('Paso 1', { exact: true })
    .fill('Batir y cocinar a fuego bajo.');
  expect(await fitsViewport(page)).toBe(true);
  await page.getByRole('button', { name: 'Guardar receta' }).click();

  await expect(
    page.getByRole('heading', { name: 'Tortilla de verano' }),
  ).toBeVisible();
  await expect(page.getByText('3 unidades')).toBeVisible();
  await expect(page.getByText(/contiene Huevo/)).toBeVisible();
  await expect(page.getByText('Huevo: sin valor nutricional')).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);
  expect(state.created).toMatchObject({
    title: 'Tortilla de verano',
    group: 'tartas_tortillas',
    lines: [{ ingredientId: 'huevo', quantity: '3', unit: 'UNIT' }],
  });

  await page.getByRole('link', { name: 'Recetas' }).first().click();
  await page.getByRole('link', { name: 'Mías' }).click();
  await expect(
    page.getByRole('link', { name: /Tortilla de verano/ }),
  ).toBeVisible();
});
