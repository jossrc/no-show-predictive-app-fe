import type { NextRequest } from 'next/server';

import {
  getImportFileLimits,
  importReservationsFile,
} from '@/features/reservation-import/api/reservation-import.server';
import type { ImportFileLimits } from '@/features/reservation-import/model/limits';
import {
  checkImportFile,
  importFileProblemMessage,
} from '@/features/reservation-import/validation/import-file';
import { routeJson } from '@/lib/api/route-result';
import {
  failureHttpStatus,
  forbiddenRequestFailure,
  invalidFileRequestFailure,
} from '@/lib/errors/api-errors';
import { isSameOriginRequest } from '@/lib/security/same-origin';

const FILE_FIELD = 'file';

const PROBLEM_STATUS = {
  MISSING: [400, 'IMPORT_FILE_REQUIRED'],
  UNSUPPORTED_EXTENSION: [415, 'UNSUPPORTED_FILE_FORMAT'],
  EMPTY: [400, 'EMPTY_FILE'],
  TOO_LARGE: [413, 'PAYLOAD_TOO_LARGE'],
} as const;

function reject(status: number, code: string, message: string): Response {
  return routeJson(invalidFileRequestFailure(status, code, message), status);
}

/** Origen, tipo y tamaño declarado: se verifican ANTES de leer el cuerpo. */
function checkEnvelope(request: NextRequest, limits: ImportFileLimits): Response | null {
  if (!isSameOriginRequest(request.headers, 'write')) {
    return routeJson(forbiddenRequestFailure(), 403);
  }
  const contentType = request.headers.get('content-type')?.toLowerCase() ?? '';
  if (!contentType.startsWith('multipart/form-data')) {
    return reject(415, 'UNSUPPORTED_MEDIA_TYPE', 'La solicitud debe enviar un archivo.');
  }
  const declared = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(declared) || declared <= 0) {
    return reject(411, 'LENGTH_REQUIRED', 'La solicitud no indica su tamaño.');
  }
  if (declared > limits.maxRequestBytes) {
    return reject(
      413,
      'PAYLOAD_TOO_LARGE',
      importFileProblemMessage('TOO_LARGE', limits.maxFileBytes),
    );
  }
  return null;
}

/** Exactamente un archivo `.csv`/`.xlsx`, no vacío y dentro del límite, en el campo `file`. */
async function readSingleFile(
  request: NextRequest,
  limits: ImportFileLimits,
): Promise<File | Response> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return reject(400, 'INVALID_INPUT', 'No pudimos leer el archivo enviado.');
  }
  const entries = [...form.entries()];
  const value = entries.length === 1 && entries[0]?.[0] === FILE_FIELD ? entries[0][1] : null;
  const file = value instanceof File ? value : null;
  const problem = checkImportFile(file, limits.maxFileBytes);
  if (!problem && file) return file;
  const kind = problem ?? 'MISSING';
  const [status, code] = PROBLEM_STATUS[kind];
  return reject(status, code, importFileProblemMessage(kind, limits.maxFileBytes));
}

/**
 * Intermediario específico de «Importación de reservas» (no es un proxy genérico): valida la
 * solicitud y reenvía UN archivo a Fastify desde el servidor con la credencial interna. El
 * contenido lo valida el backend. Sin reintentos; el archivo no se almacena ni se registra.
 */
export async function POST(request: NextRequest): Promise<Response> {
  const limits = getImportFileLimits();
  const rejected = checkEnvelope(request, limits);
  if (rejected) return rejected;
  const file = await readSingleFile(request, limits);
  if (file instanceof Response) return file;
  const result = await importReservationsFile(file);
  return routeJson(result, result.ok ? 200 : failureHttpStatus(result.error));
}
