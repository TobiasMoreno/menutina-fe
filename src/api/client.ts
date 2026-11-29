import createClient, { type Middleware } from 'openapi-fetch';
import type { components, paths } from './schema';
import { supabase } from '@/lib/supabase';

export type Schemas = components['schemas'];
export const apiBase = (
  import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:4100/api/v1'
).replace(/\/api\/v1\/?$/, '');

/** Error de la API con código estable para decidir la experiencia. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
  ) {
    super(message);
  }
}
const auth: Middleware = {
  async onRequest({ request }) {
    const { data } = (await supabase?.auth.getSession()) ?? { data: null };
    const token = data?.session?.access_token;
    if (token) request.headers.set('Authorization', 'Bearer ' + token);
    return request;
  },
};
// fetch se resuelve en cada llamada para respetar dobles de prueba.
export const api = createClient<paths>({
  baseUrl: apiBase,
  cache: 'no-store',
  fetch: (request) => globalThis.fetch(request),
});
api.use(auth);

/** Extrae los datos o lanza ApiError con el mensaje del servidor. */
export async function unwrap<T>(
  call: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<T> {
  let result: Awaited<typeof call>;
  try {
    result = await call;
  } catch {
    throw new ApiError(
      0,
      'NETWORK',
      'No pudimos conectar con Menutina. Revisá tu conexión.',
    );
  }
  const { data, error, response } = result;
  if (response.ok) return data as T;
  const body = (error ?? {}) as Partial<Schemas['ApiError']>;
  throw new ApiError(
    response.status,
    body.code ?? 'UNKNOWN',
    body.message ?? 'No pudimos completar la operación.',
    body.requestId,
  );
}
export function isApiError(error: unknown, code?: string): error is ApiError {
  return (
    error instanceof ApiError && (code === undefined || error.code === code)
  );
}
