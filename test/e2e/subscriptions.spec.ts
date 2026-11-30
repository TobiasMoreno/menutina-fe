import { test, expect, type Page } from '@playwright/test';

// Sesión sintética y API simulada con estado: sin Google, cobros ni datos reales.
const userId = '11111111-2222-4333-8444-555555555555';
const member = '0f8fad5b-d9cb-469f-a165-70867728950e';
const session = {
  access_token: 'e2e-access-token',
  refresh_token: 'e2e-refresh-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: {
    id: userId,
    aud: 'authenticated',
    role: 'authenticated',
    app_metadata: { provider: 'google' },
    user_metadata: {},
    created_at: '2026-11-28T00:00:00.000Z',
  },
};
const free = { maxPlanDays: 7, maxPrivateRecipes: 15, planCopies: false };
const premium = { maxPlanDays: 30, maxPrivateRecipes: 200, planCopies: true };
const plans = [
  { code: 'FREE', version: 1, name: 'Free', entitlements: free },
  { code: 'PREMIUM', version: 1, name: 'Premium', entitlements: premium },
];

async function mockApi(page: Page, role: 'USER' | 'ADMIN') {
  const state = {
    mine: 'FREE',
    assigned: [] as { userId: string; planCode: string }[],
    bodies: [] as unknown[],
  };
  const resolution = (code: string, source: string) => ({
    plan: plans.find((p) => p.code === code),
    source,
    since: source === 'DEFAULT' ? null : '2027-03-01T12:00:00.000Z',
    beta: { active: false, until: '2027-02-01T00:00:00.000Z' },
    effectiveFrom: 'PLAN',
    effective: code === 'PREMIUM' ? premium : free,
  });
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });
    const key = request.method() + ' ' + path;
    if (key === 'GET /me')
      return json({
        id: userId,
        role,
        timeZone: 'America/Argentina/Cordoba',
        createdAt: '2026-11-28T00:00:00.000Z',
        onboardingCompleted: true,
        hasNutritionGoals: false,
      });
    if (key === 'GET /subscriptions/plans') return json(plans);
    if (key === 'GET /me/subscription')
      return json(
        resolution(state.mine, state.mine === 'FREE' ? 'DEFAULT' : 'SIMULATED'),
      );
    if (key === 'POST /me/subscription/simulate') {
      const body = request.postDataJSON();
      state.bodies.push(body);
      state.mine = body.planCode;
      return json({ ...resolution(state.mine, 'SIMULATED'), changed: true });
    }
    if (key === 'GET /admin/subscriptions')
      return json({
        items: state.assigned.map((a) => ({
          ...a,
          planVersion: 1,
          source: 'ADMIN',
          actorId: userId,
          startsAt: '2027-03-01T12:00:00.000Z',
        })),
        nextCursor: null,
      });
    if (key === 'PUT /admin/subscriptions/' + member) {
      const body = request.postDataJSON();
      state.bodies.push(body);
      state.assigned = [{ userId: member, planCode: body.planCode }];
      return json({ ...resolution(body.planCode, 'ADMIN'), changed: true });
    }
    return route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'NOT_FOUND', message: 'x', requestId: 'r' }),
    });
  });
  return state;
}
async function open(page: Page, path: string) {
  await page.goto('/');
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    'sb-127-auth-token',
    JSON.stringify(session),
  ] as const);
  await page.goto(path);
}
const fitsViewport = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('una persona compara planes y simula Premium sin cobros', async ({
  page,
}) => {
  const state = await mockApi(page, 'USER');
  await open(page, '/app/perfil');
  await page.getByRole('link', { name: /Tu plan/ }).click();
  await expect(page.getByRole('heading', { name: 'Free' })).toBeVisible();
  await expect(page.getByRole('table')).toContainText('30 días');
  expect(await fitsViewport(page)).toBe(true);
  await page.getByRole('button', { name: 'Simular Premium' }).click();
  await expect(page.getByText(/no hay cobros/)).toBeVisible();
  await page.getByRole('button', { name: 'Confirmar' }).focus();
  await page.keyboard.press('Enter');
  await expect(
    page.getByText('Listo: ahora tenés Premium (simulado).'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Premium' })).toBeVisible();
  await expect(page.getByText(/Simulado por vos desde/)).toBeVisible();
  expect(state.bodies).toEqual([{ planCode: 'PREMIUM' }]);
});

test('administración asigna Premium y la ve entre las vigentes', async ({
  page,
}) => {
  const state = await mockApi(page, 'ADMIN');
  await open(page, '/app/perfil');
  await page.getByRole('link', { name: /Planes asignados/ }).click();
  await expect(page.getByText(/Nadie tiene un plan asignado/)).toBeVisible();
  await page.getByLabel('ID de la persona').fill(member);
  await page.getByLabel('Plan').selectOption('PREMIUM');
  await page.getByRole('button', { name: 'Guardar asignación' }).click();
  await expect(page.getByText('Asignación guardada: Premium.')).toBeVisible();
  await expect(page.getByRole('table')).toContainText(member);
  await expect(page.getByRole('table')).toContainText(
    'Asignado por administración',
  );
  expect(state.bodies).toEqual([{ planCode: 'PREMIUM' }]);
  expect(await fitsViewport(page)).toBe(true);
});
