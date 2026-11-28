import { isLoopbackHost } from '@/lib/security/loopback-host';

/**
 * Defensa para Route Handlers del propio frontend. A diferencia de las Server Actions, Next.js no
 * valida su origen: aquí se exige Host loopback y que la solicitud provenga de la misma aplicación
 * (no se confía en CORS).
 *
 * - Escrituras: `Origin` obligatorio e idéntico al host atendido.
 * - Lecturas: `Origin` opcional (un GET del mismo origen puede omitirlo), pero si existe debe
 *   coincidir; `Sec-Fetch-Site`, cuando el navegador la envía, debe ser `same-origin`.
 */
export function isSameOriginRequest(headers: Headers, kind: 'read' | 'write'): boolean {
  const host = headers.get('host');
  if (!host || !isLoopbackHost(host)) return false;

  const fetchSite = headers.get('sec-fetch-site');
  if (fetchSite !== null && fetchSite !== 'same-origin') return false;

  const origin = headers.get('origin');
  if (origin === null) return kind === 'read';
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
