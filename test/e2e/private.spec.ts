import { test, expect, type Page } from '@playwright/test';

// Sesión sintética en el formato de supabase-js. La API se simula: no hay Google ni datos reales.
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
const storageKey = 'sb-127-auth-token';

async function mockApi(page: Page) {
  const state = { admitted: false, onboarded: false, saved: null as unknown };
  const json = (status: number, body: unknown) => ({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    const key = request.method() + ' ' + path;
    if (request.headers().authorization !== 'Bearer e2e-access-token')
      return route.fulfill(
        json(401, { code: 'UNAUTHORIZED', message: 'x', requestId: 'r' }),
      );
    switch (key) {
      case 'GET /me':
        return route.fulfill(
          state.admitted
            ? json(200, {
                id: session.user.id,
                role: 'USER',
                timeZone: 'America/Argentina/Cordoba',
                createdAt: '2026-11-28T00:00:00.000Z',
                onboardingCompleted: state.onboarded,
                hasNutritionGoals: false,
              })
            : json(403, { code: 'NOT_ADMITTED', message: 'x', requestId: 'r' }),
        );
      case 'POST /admission':
        state.admitted = true;
        return route.fulfill(json(200, { id: session.user.id, role: 'USER' }));
      case 'GET /me/preferences':
        return route.fulfill(
          json(404, {
            code: 'PREFERENCES_NOT_SET',
            message: 'x',
            requestId: 'r',
          }),
        );
      case 'GET /allergens':
        return route.fulfill(
          json(200, [
            { code: 'gluten', label: 'Cereales con gluten (TACC)' },
            { code: 'mani', label: 'Maní' },
          ]),
        );
      case 'GET /recipe-groups':
        return route.fulfill(
          json(200, [{ code: 'pescado', label: 'Pescado' }]),
        );
      case 'GET /ingredients':
        return route.fulfill(
          json(200, [
            { id: 'morron-rojo', name: 'Morrón rojo', available: true },
          ]),
        );
      case 'PUT /me/preferences': {
        state.saved = request.postDataJSON();
        state.onboarded = true;
        return route.fulfill(
          json(200, {
            preferences: {
              ...(state.saved as object),
              weights: { taste: 1, nutrition: 1, shopping: 1 },
              revision: 1,
              restrictionsRevision: 1,
              onboardingCompleted: true,
              updatedAt: '2026-11-28T00:00:00.000Z',
            },
            restrictionsChanged: true,
          }),
        );
      }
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

test('una persona invitada configura su hogar y al salir no quedan datos locales', async ({
  page,
}) => {
  const state = await mockApi(page);
  await page.goto('/');
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    storageKey,
    JSON.stringify(session),
  ] as const);
  await page.goto('/app');
  await expect(
    page.getByRole('heading', { name: 'Configurá tu hogar' }),
  ).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);
  await page.getByRole('link', { name: 'Empezar' }).click();

  await expect(page.getByRole('heading', { name: 'Tu hogar' })).toBeVisible();
  await page.getByRole('button', { name: 'Una persona más' }).click();
  await page.getByLabel('Vegetariana').check();
  expect(await fitsViewport(page)).toBe(true);
  await page.getByRole('button', { name: /Siguiente/ }).click();

  await expect(
    page.getByRole('heading', { name: 'Alergias e intolerancias' }),
  ).toBeFocused();
  await page.getByLabel('Maní').selectOption('ALLERGY');
  await page.keyboard.press('Tab');
  await page.getByRole('button', { name: /Siguiente/ }).press('Enter');

  await expect(page.getByRole('heading', { name: 'Tus gustos' })).toBeVisible();
  await page
    .getByLabel('Preferencia para Morrón rojo')
    .selectOption('REJECTED');
  await expect(
    page.getByRole('button', { name: 'Quitar Morrón rojo' }),
  ).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);
  await page.getByRole('button', { name: /Siguiente/ }).click();

  await expect(page.getByRole('heading', { name: 'Tu rutina' })).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);
  await page.getByRole('button', { name: /Guardar y terminar/ }).click();
  await expect(
    page.getByText('Listo, guardamos la configuración de tu hogar.'),
  ).toBeVisible();
  expect(state.saved).toMatchObject({
    expectedRevision: null,
    completeOnboarding: true,
    people: 3,
    diet: 'VEGETARIAN',
    restrictions: [{ allergen: 'mani', kind: 'ALLERGY' }],
    ingredients: [{ ingredientId: 'morron-rojo', kind: 'REJECTED' }],
  });

  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Perfil' })
    .click();
  await page.getByRole('link', { name: /Cuenta y datos/ }).click();
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('heading', { name: 'Ingresar' })).toBeVisible();
  const keys = await page.evaluate(() => Object.keys(localStorage));
  expect(keys.filter((k) => k.startsWith('sb-'))).toEqual([]);
  await page.goto('/app/perfil');
  await expect(page).toHaveURL(/\/ingresar\?volver=%2Fapp%2Fperfil$/);
});
