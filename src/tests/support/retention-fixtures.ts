import {
  type PriorityClientList,
  priorityClientListSchema,
} from '@/features/customer-retention/api/retention.contract';
import {
  type ImportResult,
  importResultSchema,
} from '@/features/reservation-import/api/import.contract';
import { listPriorityClients } from '@/tests/mocks/fastify/retention-routes';
import { NOW } from '@/tests/support/fixtures';

/**
 * Fixtures SINTÉTICAS de retención e importación, generadas con el backend simulado y validadas
 * con los mismos contratos Zod del cliente HTTP (una fixture incoherente falla de inmediato).
 */
export function priorityListFixture(
  params: Record<string, string> = {},
  overrides: Partial<PriorityClientList> = {},
): PriorityClientList {
  const response = listPriorityClients(new URLSearchParams(params), NOW);
  return priorityClientListSchema.parse({ ...response.body, requestId: 'req-ret-1', ...overrides });
}

export function priorityClientFixture(reservationId: string, params: Record<string, string> = {}) {
  const item = priorityListFixture(params).data.find((row) => row.reservationId === reservationId);
  if (!item) throw new Error(`Reserva no prioritaria en la fixture: ${reservationId}`);
  return item;
}

const ACCEPTED = [
  { rowNumber: 2, reservationId: '900000000951001' },
  { rowNumber: 3, reservationId: '900000000951002' },
];

const REJECTED = [
  {
    rowNumber: 4,
    reservationId: '900000000951003',
    errors: [
      { code: 'UNKNOWN_CLINIC', field: 'DiaryGClinicID', message: 'La sede no existe' },
      {
        code: 'CLIENT_NOT_FOUND',
        field: 'DiaryGClientID',
        message: 'El cliente no existe en el sistema de agendamiento de origen',
      },
    ],
  },
  {
    rowNumber: 5,
    reservationId: null,
    errors: [
      {
        code: 'INVALID_COLUMN_COUNT',
        field: null,
        message: 'La fila tiene más columnas que la cabecera',
      },
    ],
  },
];

const STATUS_LABELS = {
  COMPLETED: 'Procesado: todas las filas fueron incorporadas',
  COMPLETED_WITH_REJECTIONS: 'Procesado con filas rechazadas',
  NO_ROWS_ACCEPTED: 'Procesado sin filas incorporadas',
} as const;

/** Resultado 201 del backend para cada estado del lote (conteos coherentes con el detalle). */
export function importResultFixture(status: keyof typeof STATUS_LABELS): ImportResult {
  const accepted = status === 'NO_ROWS_ACCEPTED' ? [] : ACCEPTED;
  const rejected = status === 'COMPLETED' ? [] : REJECTED;
  return importResultSchema.parse({
    batchId: '6f0d8a52-6b0e-4b8f-9a63-2d7b8f2a1c11',
    contractVersion: 'reservation_import_v1',
    fileFormat: 'CSV',
    fileSha256: 'a'.repeat(64),
    fileSizeBytes: 477,
    status,
    statusLabel: STATUS_LABELS[status],
    processedAt: '2026-11-23T15:00:00.000Z',
    totalRows: accepted.length + rejected.length,
    acceptedRows: accepted.length,
    rejectedRows: rejected.length,
    acceptedReservations: accepted,
    rejectedRowDetails: rejected,
    rejectionSummary:
      rejected.length === 0
        ? []
        : [
            {
              code: 'CLIENT_NOT_FOUND',
              message: 'El cliente no existe en el sistema de agendamiento de origen',
              rows: 1,
            },
            {
              code: 'INVALID_COLUMN_COUNT',
              message: 'La fila tiene más columnas que la cabecera',
              rows: 1,
            },
            { code: 'UNKNOWN_CLINIC', message: 'La sede no existe', rows: 1 },
          ],
    ignoredColumns: status === 'COMPLETED' ? [] : ['Observaciones'],
    predictionsGenerated: false,
    notice: 'La importación no genera predicciones.',
    actorKind: 'INTERNAL_SERVICE',
    actorUserId: null,
  });
}
