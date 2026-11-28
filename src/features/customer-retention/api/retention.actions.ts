'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';

import { recordRetentionContactRequestSchema } from '@/features/customer-retention/api/retention.contract';
import { recordRetentionContact } from '@/features/customer-retention/api/retention.server';
import type { WriteOutcome } from '@/features/operational-optimization/api/operational.actions';
import type { ApiResult } from '@/lib/api/result';
import { decimalIdSchema } from '@/lib/api/schemas';
import { invalidInputFailure } from '@/lib/errors/api-errors';

/**
 * Registro de una acción de retención ya realizada. Next.js valida el origen (CSRF) de cada
 * invocación; la entrada se valida aquí con Zod antes de contactar a Fastify. El POST nunca se
 * reintenta automáticamente: ante un resultado desconocido solo se vuelve a leer (GET).
 */

/** Conflictos o resultados no confirmados: el listado puede haber cambiado y se vuelve a leer. */
const REFRESH_ON_ERROR = new Set([
  'RESERVATION_NOT_FOUND',
  'RETENTION_NOT_ELIGIBLE',
  'RETENTION_CONTACT_ALREADY_RECORDED',
  'PREDICTION_RESERVATION_MISMATCH',
  'RESERVATION_CLIENT_MISMATCH',
  'TIMEOUT',
]);

export interface RetentionContactOutcome extends WriteOutcome {
  /** Fecha y hora del servidor al registrar (en un reintento idéntico, la original). */
  contactedAt: string;
  retentionStatusLabel: string;
  /** Siempre false: el sistema registra la gestión, no envía comunicaciones. */
  communicationSent: false;
}

const inputSchema = z.object({
  reservationId: decimalIdSchema,
  request: recordRetentionContactRequestSchema,
});

export async function recordRetentionContactAction(
  reservationId: string,
  request: unknown,
): Promise<ApiResult<RetentionContactOutcome>> {
  const input = inputSchema.safeParse({ reservationId, request });
  if (!input.success) return invalidInputFailure();

  const result = await recordRetentionContact(input.data.reservationId, input.data.request);
  if (!result.ok) {
    if (REFRESH_ON_ERROR.has(result.error.code)) refresh();
    return result;
  }
  refresh();
  const { data } = result;
  return {
    ok: true,
    status: result.status,
    requestId: result.requestId,
    data: {
      created: result.status === 201,
      replayed: data.replayed,
      contactedAt: data.contactedAt,
      retentionStatusLabel: data.retentionStatusLabel,
      communicationSent: data.communicationSent,
    },
  };
}
