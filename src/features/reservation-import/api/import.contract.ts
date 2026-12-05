import { z } from 'zod';

import {
  authorshipFields,
  envelopeSchema,
} from '@/features/operational-optimization/api/records.contract';
import { decimalIdSchema, isoDateTimeSchema } from '@/lib/api/schemas';

/**
 * `POST /api/v1/reservation-imports` (multipart, un archivo en el campo `file`).
 * Fuente: `ImportReservationsSchema.ts` y `ReservationImportContract.ts` del backend.
 *
 * 201 significa que se registró un lote, no que todas las filas fueron aceptadas. Los errores
 * generales del archivo (sin lote) llegan como 413/415/422 con el sobre de error común.
 */
export const IMPORT_BATCH_STATUSES = [
  'COMPLETED',
  'COMPLETED_WITH_REJECTIONS',
  'NO_ROWS_ACCEPTED',
] as const;
export type ImportBatchStatus = (typeof IMPORT_BATCH_STATUSES)[number];

/** Error de una fila. `field = null` indica que afecta a la fila completa. */
export const importRowErrorSchema = z.object({
  code: z.string(),
  field: z.string().nullable(),
  message: z.string(),
});

export const importResultSchema = z.object({
  batchId: z.string(),
  contractVersion: z.literal('reservation_import_v1'),
  fileFormat: z.enum(['CSV', 'XLSX']),
  fileSha256: z.string(),
  fileSizeBytes: z.number().int().positive(),
  status: z.enum(IMPORT_BATCH_STATUSES),
  statusLabel: z.string(),
  processedAt: isoDateTimeSchema,
  totalRows: z.number().int().nonnegative(),
  acceptedRows: z.number().int().nonnegative(),
  rejectedRows: z.number().int().nonnegative(),
  /** Filas efectivamente persistidas por este lote. */
  acceptedReservations: z.array(
    z.object({ rowNumber: z.number().int(), reservationId: decimalIdSchema }),
  ),
  /** El valor recibido nunca se devuelve: solo fila, identificador (si existe) y motivos. */
  rejectedRowDetails: z.array(
    z.object({
      rowNumber: z.number().int(),
      reservationId: z.string().nullable(),
      errors: z.array(importRowErrorSchema).min(1),
    }),
  ),
  /** Filas rechazadas por motivo: una fila con varios motivos cuenta en cada uno. */
  rejectionSummary: z.array(
    z.object({ code: z.string(), message: z.string(), rows: z.number().int().positive() }),
  ),
  ignoredColumns: z.array(z.string()),
  /** La importación nunca genera predicciones. */
  predictionsGenerated: z.literal(false),
  notice: z.string(),
  ...authorshipFields,
});
export type ImportResult = z.infer<typeof importResultSchema>;

export const importResponseSchema = envelopeSchema(importResultSchema);
