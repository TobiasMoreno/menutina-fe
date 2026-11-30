import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, type BrowserContext, type Page } from '@playwright/test';

// Service worker real en Chromium; API simulada y sesión sintética, sin datos reales.
test.use({ serviceWorkers: 'allow' });

const userId = '11111111-2222-4333-8444-555555555555';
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
const snapshot = {
  format: 1,
  userId,
  downloadedAt: new Date().toISOString(),
  plan: {
    id: 'p1',
    startDate: '2027-03-01',
    days: 7,
    people: 2,
    revision: 1,
    restrictionsOutdated: false,
    items: [
      {
        date: '2027-03-01',
        slot: 'LUNCH',
        status: 'PLANNED',
        servings: 2,
        versionId: 'v1',
        title: 'Guiso de lentejas',
        compatible: true,
      },
    ],
  },
  shopping: {
    planId: 'p1',
    planRevision: 1,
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
            ingredientId: 'lentejas',
            name: 'Lentejas',
            unit: 'G',
            state: 'RAW',
            week: null,
            perishable: false,
            ediblePortionOnly: false,
            required: '500',
            purchased: '0',
            pending: '500',
            requiredText: '500 g',
            purchasedText: '0 g',
            pendingText: '500 g',
          },
        ],
      },
    ],
  },
  recipes: [
    {
      versionId: 'v1',
      title: 'Guiso de lentejas',
      servings: 2,
      lines: [{ name: 'Lentejas', quantity: '250', unit: 'G', state: 'RAW' }],
      steps: ['Remojar.', 'Cocinar.'],
    },
  ],
};

async function mockApi(context: BrowserContext) {
  const seen: string[] = [];
  await context.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api/v1', '');
    seen.push(path);
    const json = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });
    if (path === '/me')
      return json({
        id: userId,
        role: 'USER',
        timeZone: 'America/Argentina/Cordoba',
        createdAt: '2026-11-28T00:00:00.000Z',
        onboardingCompleted: true,
        hasNutritionGoals: false,
      });
    if (path === '/me/offline') return json(snapshot);
    return route.fulfill({ status: 404, body: '{}' });
  });
  return seen;
}
/** Espera a que el service worker controle la página. */
async function controlled(page: Page) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, {
          once: true,
        }),
      );
  });
}
const signIn = (page: Page) =>
  page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    'sb-127-auth-token',
    JSON.stringify(session),
  ] as const);
const storedSnapshots = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const request = indexedDB.open('menutina-offline');
        request.onupgradeneeded = () => {
          // No existía: se descarta la base vacía creada por la consulta.
          request.transaction?.abort();
          resolve(0);
        };
        request.onsuccess = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('snapshots')) {
            db.close();
            return resolve(0);
          }
          const count = db
            .transaction('snapshots', 'readonly')
            .objectStore('snapshots')
            .count();
          count.onsuccess = () => {
            db.close();
            resolve(count.result);
          };
        };
        request.onerror = () => resolve(0);
      }),
  );

test('es instalable y el shell abre sin red después de la primera visita', async ({
  page,
  context,
}) => {
  await page.goto('/');
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>('link[rel=manifest]');
    const res = await fetch(link!.href);
    return res.json();
  });
  expect(manifest).toMatchObject({
    start_url: '/app',
    display: 'standalone',
    lang: 'es-AR',
  });
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(
    expect.arrayContaining(['192x192', '512x512']),
  );
  for (const icon of manifest.icons as { src: string }[])
    expect((await page.request.get(icon.src)).ok()).toBe(true);
  await controlled(page);
  // El shell no guarda respuestas de la API.
  const cached = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys())
      for (const req of await (await caches.open(name)).keys())
        urls.push(req.url);
    return urls;
  });
  expect(cached.some((u) => u.includes('/api/'))).toBe(false);
  expect(cached).toEqual(
    expect.arrayContaining([expect.stringMatching(/\/index\.html$/)]),
  );

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('/beta');
  await expect(page).toHaveTitle(/Beta privada/);
  await context.setOffline(false);
});

test('avisa de una versión nueva y la aplica al confirmar', async ({
  page,
}) => {
  await page.goto('/');
  await controlled(page);
  // Un despliegue nuevo publica otro sw.js. Playwright no intercepta el script del
  // worker, así que se cambia el archivo servido (mismo largo) y se restaura al final.
  const file = join(process.cwd(), 'dist-e2e', 'sw.js');
  const original = readFileSync(file, 'utf8');
  const next = 'e2e0000000000002';
  writeFileSync(
    file,
    original.replace(
      /const VERSION = '[0-9a-f]{16}'/,
      `const VERSION = '${next}'`,
    ),
  );
  try {
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration?.update();
    });
    const notice = page.getByText('Hay una versión nueva de Menutina.');
    await expect(notice).toBeVisible({ timeout: 15_000 });
    const reloaded = page.waitForEvent('load');
    await page.getByRole('button', { name: 'Actualizar' }).click();
    await reloaded;
    await expect(notice).toBeHidden();
    const keys = await page.evaluate(() => caches.keys());
    expect(keys).toEqual(['menutina-shell-' + next]);
  } finally {
    writeFileSync(file, original);
  }
});

test('AC-019/AC-020: descarga, lee sin red y al salir no queda nada', async ({
  page,
  context,
}) => {
  const seen = await mockApi(context);
  await page.goto('/');
  await signIn(page);
  await controlled(page);
  await page.goto('/app/sin-conexion');
  await page
    .getByRole('button', { name: /Descargar para usar sin conexión/ })
    .click();
  await expect(page.getByText(/Listo: podés consultar/)).toBeVisible();
  expect(await storedSnapshots(page)).toBe(1);

  await context.setOffline(true);
  await page.goto('/app');
  await page.getByRole('link', { name: 'Ver lo descargado' }).click();
  await expect(
    page.getByRole('link', { name: 'Guiso de lentejas' }),
  ).toBeVisible();
  await expect(page.getByText('Faltan 500 g de 500 g')).toBeVisible();
  await expect(
    page.getByRole('button', { name: /Actualizar descarga/ }),
  ).toBeDisabled();
  await page.getByText('Guiso de lentejas', { exact: true }).last().click();
  await expect(page.getByText('Remojar.')).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);

  await context.setOffline(false);
  await page.goto('/app/perfil/cuenta');
  await page.getByRole('button', { name: /Cerrar sesión/ }).click();
  await expect(page).toHaveURL(/\/ingresar|\/$/);
  expect(await storedSnapshots(page)).toBe(0);
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter((k) => k.startsWith('sb-')),
    ),
  ).toEqual([]);
  expect(seen).toContain('/me/offline');
});

test('cambiar de cuenta purga la descarga de la anterior', async ({
  page,
  context,
}) => {
  await mockApi(context);
  await page.goto('/');
  await signIn(page);
  await page.goto('/app/sin-conexion');
  await page
    .getByRole('button', { name: /Descargar para usar sin conexión/ })
    .click();
  await expect(page.getByText(/Listo: podés consultar/)).toBeVisible();
  // Otra persona ingresa en el mismo dispositivo.
  const other = {
    ...session,
    user: { ...session.user, id: '99999999-2222-4333-8444-555555555555' },
  };
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [
    'sb-127-auth-token',
    JSON.stringify(other),
  ] as const);
  await page.goto('/app/sin-conexion');
  await expect(page.getByText(/Todavía no descargaste tu menú/)).toBeVisible();
  await expect.poll(() => storedSnapshots(page)).toBe(0);
});
