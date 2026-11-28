import { z } from 'zod';

import type { ApiFailure, ApiResult } from '@/lib/api/result';
import { reasonSchema } from '@/lib/api/schemas';
import { networkFailure } from '@/lib/errors/api-errors';

/**
 * Resultados (`ApiResult`) que los Route Handlers propios devuelven al navegador como JSON. El
 * navegador los valida antes de usarlos: una respuesta inesperada se trata como resultado no
 * confirmado, nunca como éxito.
 */
const apiErrorSchema = z.object({
  kind: z.enum([
    'http',
    'network',
    'timeout',
    'invalid_response',
    'configuration',
    'invalid_input',
  ]),
  status: z.number().int().nullable(),
  code: z.string(),
  message: z.string(),
  requestId: z.string().nullable(),
  reasons: z.array(reasonSchema),
  fieldErrors: z.array(z.object({ field: z.string(), message: z.string() })),
  details: z
    .object({
      columns: z.array(z.string()).optional(),
      maxRows: z.number().int().optional(),
    })
    .optional(),
});

const apiFailureSchema = z.object({ ok: z.literal(false), error: apiErrorSchema });

export function apiResultSchema<T>(data: z.ZodType<T>) {
  return z.union([
    z.object({
      ok: z.literal(true),
      status: z.number().int(),
      data,
      requestId: z.string().nullable(),
    }),
    apiFailureSchema,
  ]);
}

/** Respuesta JSON de un Route Handler: nunca se almacena en caché. */
export function routeJson(result: ApiResult<unknown>, status = 200): Response {
  return Response.json(result, { status, headers: { 'cache-control': 'no-store' } });
}

/** Lee el cuerpo de error de un Route Handler; si no es interpretable, el resultado es desconocido. */
export async function readRouteFailure(response: Response): Promise<ApiFailure> {
  try {
    const parsed = apiFailureSchema.safeParse(await response.json());
    if (parsed.success) return parsed.data as ApiFailure;
  } catch {
    // Cuerpo vacío o no JSON: se informa como fallo de comunicación.
  }
  return networkFailure();
}

/** Lee un `ApiResult` de un Route Handler validando los datos con su contrato. */
export async function readRouteResult<T>(
  response: Response,
  data: z.ZodType<T>,
): Promise<ApiResult<T>> {
  try {
    const parsed = apiResultSchema(data).safeParse(await response.json());
    if (parsed.success) return parsed.data as ApiResult<T>;
  } catch {
    // Cuerpo vacío o no JSON: se informa como fallo de comunicación.
  }
  return networkFailure();
}
