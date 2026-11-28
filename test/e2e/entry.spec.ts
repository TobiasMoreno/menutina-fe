import { test, expect } from '@playwright/test';
test('la entrada permite consultar el estado y volver con teclado', async ({
  page,
}) => {
  await page.route('**/api/v1/health/ready', (route) =>
    route.fulfill({ json: { status: 'ok' } }),
  );
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Tu menú,tu rutina.',
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const link = page.getByRole('link', { name: 'Conocer la beta' });
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toHaveText(
    'El servicio está disponible.',
  );
  await page.getByRole('link', { name: 'Volver al inicio' }).click();
  await expect(link).toBeVisible();
});
