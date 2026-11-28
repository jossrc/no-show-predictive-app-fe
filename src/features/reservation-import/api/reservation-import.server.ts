import 'server-only';

import {
  importResponseSchema,
  type ImportResult,
} from '@/features/reservation-import/api/import.contract';
import {
  type ImportFileLimits,
  resolveImportLimits,
} from '@/features/reservation-import/model/limits';
import { fastifyMultipartRequest } from '@/lib/api/fastify-client';
import { type ApiResult, mapApiResult } from '@/lib/api/result';
import { API_TIMEOUTS } from '@/lib/api/timeouts';

export const RESERVATION_IMPORTS_PATH = '/api/v1/reservation-imports';

/**
 * Límite local de tamaño (`RESERVATION_IMPORT_MAX_FILE_BYTES`, solo servidor). Debe coincidir con
 * el configurado en el backend; sin valor válido se usa el predeterminado del backend (5 MiB).
 */
export function getImportFileLimits(): ImportFileLimits {
  return resolveImportLimits(process.env.RESERVATION_IMPORT_MAX_FILE_BYTES);
}

/**
 * Envía UN archivo en el campo `file`. El archivo solo existe en memoria durante la solicitud: no
 * se escribe en disco ni se registra. Nunca se reintenta automáticamente (el resultado de un
 * timeout es desconocido).
 */
export async function importReservationsFile(file: File): Promise<ApiResult<ImportResult>> {
  const form = new FormData();
  form.append('file', file, file.name);
  const result = await fastifyMultipartRequest({
    path: RESERVATION_IMPORTS_PATH,
    form,
    schema: importResponseSchema,
    timeoutMs: API_TIMEOUTS.fileImport,
  });
  return mapApiResult(result, (envelope) => envelope.data);
}
