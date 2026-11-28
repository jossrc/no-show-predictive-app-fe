import 'server-only';

import {
  type PriorityClientList,
  priorityClientListSchema,
  type RecordRetentionContactRequest,
  type RecordRetentionContactResponse,
  recordRetentionContactResponseSchema,
} from '@/features/customer-retention/api/retention.contract';
import type { RetentionFilters, RetentionQuery } from '@/features/customer-retention/model/query';
import { toExportParams, toPriorityClientParams } from '@/features/customer-retention/model/urls';
import { fastifyDownload, fastifyRequest } from '@/lib/api/fastify-client';
import { reservationPath } from '@/lib/api/paths';
import { type ApiResult, mapApiResult } from '@/lib/api/result';
import { API_TIMEOUTS } from '@/lib/api/timeouts';

/**
 * Acceso servidor-servidor a la gestión de retención. Los GET son lecturas puras (no generan
 * predicciones); el POST solo se invoca desde una Server Action tras una confirmación explícita.
 */

export const PRIORITY_CLIENTS_PATH = '/api/v1/retention/priority-clients';
export const PRIORITY_CLIENTS_EXPORT_PATH = '/api/v1/retention/priority-clients/export';

export function listPriorityClients(query: RetentionQuery): Promise<ApiResult<PriorityClientList>> {
  return fastifyRequest({
    path: PRIORITY_CLIENTS_PATH,
    query: toPriorityClientParams(query),
    schema: priorityClientListSchema,
    timeoutMs: API_TIMEOUTS.read,
  });
}

export async function recordRetentionContact(
  reservationId: string,
  request: RecordRetentionContactRequest,
): Promise<ApiResult<RecordRetentionContactResponse>> {
  const result = await fastifyRequest({
    method: 'POST',
    path: reservationPath(reservationId, '/retention-contacts'),
    body: request,
    schema: recordRetentionContactResponseSchema,
    timeoutMs: API_TIMEOUTS.retentionWrite,
  });
  return mapApiResult(result, (envelope) => envelope.data);
}

/** CSV completo con los mismos filtros y orden del listado (sin paginación). */
export function downloadPriorityClients(filters: RetentionFilters, signal?: AbortSignal) {
  return fastifyDownload({
    path: PRIORITY_CLIENTS_EXPORT_PATH,
    query: toExportParams(filters),
    contentTypes: ['text/csv'],
    timeoutMs: API_TIMEOUTS.fileExport,
    signal,
  });
}
