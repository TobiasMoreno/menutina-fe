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
const text =
  '*Lista de compras*\nSemana 1: del 1 de marzo al 7 de marzo\n\n*Almacén*\n• Arroz largo fino: 1,25 kg';

async function mockApi(page: Page) {
  const state = { purchased: '0' };
  const json = (status: number, body: unknown) => ({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace('/api/v1', '');
    switch (request.method() + ' ' + path) {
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
      case 'GET /meal-plans/active':
        return route.fulfill(
          json(200, { id: 'p1', status: 'ACTIVE', items: [] }),
        );
      case 'GET /meal-plans/p1/shopping-list': {
        const done = state.purchased === '1250';
        return route.fulfill(
          json(200, {
            planId: 'p1',
            planRevision: 1,
            months: ['2027-03'],
            categories: [{ code: 'almacen', label: 'Almacén' }],
            planStatus: 'ACTIVE',
            period: 'week',
            week: 0,
            show: 'pending',
            weeks: [{ index: 0, from: '2027-03-01', to: '2027-03-07' }],
            title: 'Lista de compras',
            subtitle: 'Semana 1: del 1 de marzo al 7 de marzo',
            sections: done
              ? []
              : [
                  {
                    category: 'almacen',
                    label: 'Almacén',
                    rows: [
                      {
                        ingredientId: 'arroz-largo-fino',
                        name: 'Arroz largo fino',
                        unit: 'G',
                        state: 'RAW',
                        week: 0,
                        perishable: false,
                        ediblePortionOnly: false,
                        required: '1250',
                        purchased: '0',
                        pending: '1250',
                        requiredText: '1,25 kg',
                        purchasedText: '0 g',
                        pendingText: '1,25 kg',
                      },
                    ],
                  },
                ],
          }),
        );
      }
      case 'GET /meal-plans/p1/shopping-list/text':
        return route.fulfill({
          status: 200,
          contentType: 'text/plain; charset=utf-8',
          body: text,
        });
      case 'GET /meal-plans/p1/shopping-list/pdf':
        return route.fulfill({
          status: 200,
          contentType: 'application/pdf',
          body: '%PDF-1.4\n%%EOF\n',
        });
      case 'PUT /meal-plans/p1/purchases':
        state.purchased = request.postDataJSON().entries[0].purchased;
        return route.fulfill({ status: 204 });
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

test('copia la lista para WhatsApp, descarga el PDF y marca lo comprado', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const state = await mockApi(page);
  await page.goto('/');
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    'sb-127-auth-token',
    JSON.stringify(session),
  ] as const);
  await page.goto('/app');
  await page
    .getByRole('navigation', { name: 'Principal' })
    .getByRole('link', { name: 'Compras' })
    .click();
  await expect(page.getByRole('heading', { name: 'Almacén' })).toBeVisible();
  await expect(page.getByText('1,25 kg')).toBeVisible();
  expect(await fitsViewport(page)).toBe(true);

  await page.getByRole('button', { name: /Copiar para WhatsApp/ }).click();
  await expect(page.getByText(/Copiamos la lista/)).toBeVisible();
  // El portapapeles de Windows guarda saltos de línea como CRLF.
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.replace(/\r\n/g, '\n')).toBe(text);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Descargar PDF/ }).click();
  expect((await download).suggestedFilename()).toBe('lista-de-compras.pdf');

  // Marcar con teclado.
  await page.getByLabel(/Arroz largo fino/).focus();
  await page.keyboard.press('Space');
  await expect(
    page.getByText('No queda nada por comprar en este período.'),
  ).toBeVisible();
  expect(state.purchased).toBe('1250');
});

test('recorre Compras sólo con teclado: período, rubro, compra parcial y copia', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const seen: { list: string[]; text: string[]; puts: unknown[] } = {
    list: [],
    text: [],
    puts: [],
  };
  const row = (purchased: string) => ({
    ingredientId: 'papa',
    name: 'Papa',
    unit: 'G',
    state: 'RAW',
    week: 0,
    perishable: true,
    ediblePortionOnly: false,
    required: '1500',
    purchased,
    pending: String(1500 - Number(purchased)),
    requiredText: '1,5 kg',
    purchasedText: purchased === '0' ? '0 g' : '500 g',
    pendingText: purchased === '0' ? '1,5 kg' : '1 kg',
  });
  let purchased = '0';
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/v1', '');
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });
    if (path === '/me')
      return json({
        id: session.user.id,
        role: 'USER',
        timeZone: 'America/Argentina/Cordoba',
        createdAt: '2026-11-28T00:00:00.000Z',
        onboardingCompleted: true,
        hasNutritionGoals: false,
      });
    if (path === '/meal-plans/active')
      return json({ id: 'p1', status: 'ACTIVE', items: [] });
    if (path === '/meal-plans/p1/shopping-list') {
      seen.list.push(url.search);
      const period = url.searchParams.get('period') ?? 'week';
      const month = period === 'month' ? url.searchParams.get('month') : null;
      return json({
        planId: 'p1',
        planRevision: 3,
        months: ['2027-03', '2027-04'],
        categories: [
          { code: 'almacen', label: 'Almacén' },
          { code: 'verduleria', label: 'Verdulería' },
        ],
        planStatus: 'ACTIVE',
        period,
        week: period === 'week' ? 0 : null,
        month,
        show: 'pending',
        weeks: [{ index: 0, from: '2027-03-29', to: '2027-04-04' }],
        title: 'Lista de compras',
        subtitle:
          period === 'month' ? 'abril de 2027' : 'Semana 1: del 29 de marzo',
        sections: [
          {
            category: 'verduleria',
            label: 'Verdulería',
            rows: [row(purchased)],
          },
        ],
      });
    }
    if (path === '/meal-plans/p1/shopping-list/text') {
      seen.text.push(url.search);
      return route.fulfill({
        status: 200,
        contentType: 'text/plain; charset=utf-8',
        body: '*Lista de compras*\nabril de 2027\n\n*Verdulería*\n• Papa: 1 kg',
      });
    }
    if (request.method() === 'PUT' && path === '/meal-plans/p1/purchases') {
      const body = request.postDataJSON();
      seen.puts.push(body);
      purchased = body.entries[0].purchased;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ status: 404, body: '{}' });
  });
  await page.goto('/');
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    'sb-127-auth-token',
    JSON.stringify(session),
  ] as const);
  await page.goto('/app/compras');
  await expect(page.getByRole('heading', { name: 'Verdulería' })).toBeVisible();

  /** Avanza con Tab hasta el control; falla si no se alcanza por teclado. */
  const tabTo = async (target: ReturnType<Page['locator']>) => {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      if (await target.evaluate((el) => el === document.activeElement)) return;
    }
    throw new Error('No se alcanzó con Tab: ' + target.toString());
  };
  await page.locator('body').focus();

  // Período: abril, por la semana que cruza de mes.
  const april = page.getByRole('button', { name: 'abril de 2027' });
  await tabTo(april);
  await page.keyboard.press('Enter');
  await expect(april).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('p.lead')).toHaveText('abril de 2027');
  expect(seen.list.at(-1)).toContain('period=month');
  expect(seen.list.at(-1)).toContain('month=2027-04');

  // Rubro con flechas.
  const category = page.getByLabel('Rubro');
  await tabTo(category);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(category).toHaveValue('verduleria');
  await expect.poll(() => seen.list.at(-1)).toContain('category=verduleria');

  // Compra parcial con coma decimal, desde el mes.
  const edit = page.getByRole('button', {
    name: 'Compré otra cantidad de Papa',
  });
  await tabTo(edit);
  // Escape cierra sin guardar y devuelve el foco.
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Compré (g)')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(edit).toBeFocused();
  expect(seen.puts).toEqual([]);
  await page.keyboard.press('Enter');
  const amount = page.getByLabel('Compré (g)');
  await expect(amount).toBeFocused();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('500,0');
  await page.keyboard.press('Enter');
  await expect(
    page.getByText('Ya compraste 500 g; faltan 1 kg de 1,5 kg.'),
  ).toBeVisible();
  await expect(edit).toBeFocused();
  expect(seen.puts.at(-1)).toEqual({
    expectedRevision: 3,
    entries: [
      {
        ingredientId: 'papa',
        unit: 'G',
        state: 'RAW',
        week: 0,
        month: '2027-04',
        expectedPurchased: '0',
        purchased: '500.0',
      },
    ],
  });

  // Copiar usa el mismo filtro que la vista.
  await tabTo(page.getByRole('button', { name: /Copiar para WhatsApp/ }));
  await page.keyboard.press('Enter');
  await expect(page.getByText(/Copiamos la lista/)).toBeVisible();
  const copied = seen.text.at(-1) ?? '';
  for (const part of ['period=month', 'month=2027-04', 'category=verduleria'])
    expect(copied).toContain(part);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
