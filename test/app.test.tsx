import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { expect, test, vi } from 'vitest';
import { App } from '../src/app';
function show(route = '/') {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[route]}>
        <App />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
test('entrada y navegación a la beta', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(Response.json({ status: 'ok' })),
  );
  show();
  fireEvent.click(screen.getByRole('link', { name: 'Conocer la beta' }));
  expect(await screen.findByText('El servicio está disponible.')).toBeVisible();
});
test('un error permite volver a comprobar la conexión', async () => {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValueOnce(Response.json({ status: 'ok' }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ status: 'ok' })),
  );
  show('/beta');
  expect(
    await screen.findByText('No pudimos conectar con Menutina.'),
  ).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Volver a comprobar' }));
  expect(await screen.findByText('El servicio está disponible.')).toBeVisible();
});
