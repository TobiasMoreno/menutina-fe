import type { paths } from './schema';
type Readiness =
  paths['/api/v1/health/ready']['get']['responses'][200]['content']['application/json'];
export async function checkReadiness(signal: AbortSignal): Promise<Readiness> {
  const base =
    import.meta.env.VITE_API_BASE_URL ?? 'http://127.0.0.1:4100/api/v1';
  const response = await fetch(base.replace(/\/$/, '') + '/health/ready', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('La conexión no está disponible.');
  const data: unknown = await response.json();
  if (
    typeof data !== 'object' ||
    data === null ||
    !('status' in data) ||
    data.status !== 'ok'
  )
    throw new Error('Respuesta de conexión inesperada.');
  return { status: data.status };
}
