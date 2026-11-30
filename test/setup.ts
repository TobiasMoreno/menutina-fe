import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
// Con varias suites en paralelo, 1 s de espera para findBy* resultó intermitente.
configure({ asyncUtilTimeout: 3000 });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
