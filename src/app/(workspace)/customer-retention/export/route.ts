import type { NextRequest } from 'next/server';

import { downloadPriorityClients } from '@/features/customer-retention/api/retention.server';
import { parseExportParams } from '@/features/customer-retention/model/query';
import { routeJson } from '@/lib/api/route-result';
import {
  failureHttpStatus,
  forbiddenRequestFailure,
  invalidInputFailure,
} from '@/lib/errors/api-errors';
import { isSameOriginRequest } from '@/lib/security/same-origin';

const FALLBACK_DISPOSITION = 'attachment; filename="clientes-prioritarios-retencion.csv"';

/**
 * Intermediario específico de «Exportar CSV» (no es un proxy genérico): valida los filtros con
 * lista blanca, consulta Fastify desde el servidor con la credencial interna y reenvía el CSV como
 * flujo, sin almacenarlo completo. Un error del backend se responde como JSON (nunca como archivo).
 * Si el navegador cancela la descarga, se cancela también la consulta al backend.
 */
export async function GET(request: NextRequest): Promise<Response> {
  if (!isSameOriginRequest(request.headers, 'read')) {
    return routeJson(forbiddenRequestFailure(), 403);
  }
  const filters = parseExportParams(request.nextUrl.searchParams);
  if (!filters) return routeJson(invalidInputFailure(), 400);

  const result = await downloadPriorityClients(filters, request.signal);
  if (!result.ok) return routeJson(result, failureHttpStatus(result.error));

  const upstream = result.response;
  const disposition = upstream.headers.get('content-disposition') ?? '';
  const headers = new Headers({
    'content-type': upstream.headers.get('content-type') ?? 'text/csv; charset=utf-8',
    // El nombre lo define el backend; solo se fuerza la descarga si no llegó como adjunto.
    'content-disposition': disposition.startsWith('attachment')
      ? disposition
      : FALLBACK_DISPOSITION,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  if (result.requestId) headers.set('x-request-id', result.requestId);
  return new Response(upstream.body, { status: 200, headers });
}
