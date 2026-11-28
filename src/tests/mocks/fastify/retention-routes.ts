import { scoreRunId } from '@/tests/mocks/fastify/fixtures/reservations';
import { RETENTION_IDS } from '@/tests/mocks/fastify/fixtures/retention';
import { findMockReservation } from '@/tests/mocks/fastify/mock-reservations';
import { mockData, mockError, mockOk, type MockResponse } from '@/tests/mocks/fastify/responses';
import {
  ineligibility,
  isMockResponse,
  latestScore,
  MOCK_RETENTION_CLINICS,
  parseRetentionFilters,
  priorityClientBody,
  priorityRows,
  type RetentionFilters,
  retentionWindow,
} from '@/tests/mocks/fastify/retention-rules';
import { buildRetentionContact, retentionStore } from '@/tests/mocks/fastify/retention-store';

/**
 * Rutas de retención del backend SIMULADO, con los mismos parámetros, cuerpos estrictos y códigos
 * del contrato. Solo pruebas: los registros viven en memoria y nunca se envían comunicaciones.
 */
export const RETENTION_LIST_PATH = '/api/v1/retention/priority-clients';
export const RETENTION_EXPORT_PATH = '/api/v1/retention/priority-clients/export';

const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

const MESSAGES: Record<string, string> = {
  RESERVATION_NOT_SCHEDULED: 'La reserva no está programada (cancelada o pasada)',
  APPOINTMENT_NOT_FUTURE: 'La cita ya comenzó o pasó',
  APPOINTMENT_OUTSIDE_RETENTION_WINDOW: 'La cita no está dentro de las próximas 72 horas',
  NOT_SCORED: 'La reserva no tiene una estimación persistida del modelo elegido',
  PREDICTION_NOT_LATEST:
    'La predicción indicada no es la última del modelo para esta reserva; vuelva a consultar',
  EXPERIMENTAL_BAND_UNAVAILABLE: 'La estimación no tiene banda experimental research v2',
  PREDICTION_NOT_HIGH: 'La banda experimental de la estimación no es Alta',
};

/** Cursor opaco firmado con el contexto: no puede reutilizarse con otros filtros u orden. */
function signature(filters: RetentionFilters): string {
  return [
    filters.sort,
    filters.direction,
    filters.modelKey,
    filters.clinicId ?? '-',
    filters.retentionStatus ?? '-',
  ].join(':');
}

function encodeCursor(filters: RetentionFilters, offset: number): string {
  return Buffer.from(`${signature(filters)}|${offset}`).toString('base64url');
}

function decodeCursor(filters: RetentionFilters, cursor: string): number | null {
  const [sig, offset] = Buffer.from(cursor, 'base64url').toString().split('|');
  return sig === signature(filters) && /^\d+$/.test(offset ?? '') ? Number(offset) : null;
}

function policyFor(modelKey: string) {
  const key = modelKey === 'random_forest_full_v1' ? 'a' : 'b';
  return {
    modelKey,
    policyId: `synthetic-${modelKey}`,
    policyVersion: 'synthetic-research-v2',
    policyHash: key.repeat(64),
    status: 'RESEARCH_PROVISIONAL',
    classificationBasis: 'RESEARCH_PROVISIONAL',
    operationalUseAllowed: false,
    notice: 'Política sintética exclusiva de pruebas.',
  };
}

export function listPriorityClients(params: URLSearchParams, now: Date): MockResponse {
  const filters = parseRetentionFilters(params, ['limit', 'cursor']);
  if (isMockResponse(filters)) return filters;
  const cursor = params.get('cursor');
  const offset = cursor === null ? 0 : decodeCursor(filters, cursor);
  if (offset === null) {
    return mockError(
      422,
      'INVALID_CURSOR',
      'El cursor de paginación no es válido para esta consulta',
    );
  }
  const limit = Number(params.get('limit') ?? '25');
  const noPolicy = filters.clinicId === MOCK_RETENTION_CLINICS.noPolicy;
  const storeDown = filters.clinicId === MOCK_RETENTION_CLINICS.storeDown;
  const store = retentionStore(now);
  const rows = noPolicy || storeDown ? [] : priorityRows(filters, store, now);
  const page = rows.slice(offset, offset + limit);
  return mockOk({
    data: page.map((item) => priorityClientBody(item, filters.modelKey, store, now)),
    pagination: {
      limit,
      nextCursor: offset + limit < rows.length ? encodeCursor(filters, offset + limit) : null,
    },
    window: retentionWindow(now),
    sort: {
      field: filters.sort,
      direction: filters.direction,
      modelKey: filters.modelKey,
      semantics: filters.sort === 'appointmentAt' ? 'CHRONOLOGICAL' : 'EXPLORATORY_SCORE_ORDER',
    },
    filters: {
      clinicId: filters.clinicId === null ? null : Number(filters.clinicId),
      retentionStatus: filters.retentionStatus,
    },
    experimentalClassificationUnavailable: noPolicy,
    experimentalRiskPolicy: noPolicy ? null : policyFor(filters.modelKey),
    riskPolicyStatus: 'pending_validation',
    predictiveStoreAvailable: !storeDown,
  });
}

/** JSON estricto (sin coerción ni propiedades adicionales), como el backend. */
const CONTACT_FIELDS: Record<string, RegExp> = {
  clientId: /^[1-9][0-9]{0,17}$/,
  modelKey: /^(random_forest_full_v1|xgboost_full_v1)$/,
  predictionRunId: UUID,
};

function parseContactBody(
  raw: string | null,
): { clientId: string; modelKey: string; predictionRunId: string } | null {
  let body: unknown;
  try {
    body = JSON.parse(raw ?? '');
  } catch {
    return null;
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record);
  const valid =
    keys.length === Object.keys(CONTACT_FIELDS).length &&
    keys.every((key) => {
      const value = record[key];
      return typeof value === 'string' && Boolean(CONTACT_FIELDS[key]?.test(value));
    });
  if (!valid) return null;
  const { clientId, modelKey, predictionRunId } = record as Record<string, string>;
  return {
    clientId: clientId ?? '',
    modelKey: modelKey ?? '',
    predictionRunId: (predictionRunId ?? '').toLowerCase(),
  };
}

const notEligible = (codes: string[]) =>
  mockError(
    409,
    'RETENTION_NOT_ELIGIBLE',
    'La reserva no cumple las condiciones para registrar una acción de retención',
    {
      reasons: codes.map((code) => ({ code, message: MESSAGES[code] ?? code })),
    },
  );

export function recordRetentionContact(
  reservationId: string,
  raw: string | null,
  now: Date,
): MockResponse {
  const body = parseContactBody(raw);
  if (!body)
    return mockError(400, 'REQUEST_VALIDATION_ERROR', 'La solicitud contiene datos inválidos');
  const reservation = findMockReservation(reservationId);
  if (!reservation) return mockError(404, 'RESERVATION_NOT_FOUND', 'Reserva no encontrada');
  if (reservation.clientId !== body.clientId) {
    return mockError(
      409,
      'RESERVATION_CLIENT_MISMATCH',
      'El cliente indicado no corresponde a la reserva',
    );
  }
  const store = retentionStore(now);
  const existing = store.contacts.get(reservation.id);
  if (existing) {
    if (existing.modelKey === body.modelKey && existing.predictionRunId === body.predictionRunId) {
      return mockData({ ...existing, replayed: true }, 200);
    }
    const { contactId, contactedAt, modelKey, predictionRunId } = existing;
    return mockError(
      409,
      'RETENTION_CONTACT_ALREADY_RECORDED',
      'La acción de retención de esta reserva ya fue registrada con otra predicción',
      { contactId, contactedAt, modelKey, predictionRunId },
    );
  }
  const score = latestScore(reservation, body.modelKey);
  if (!score || scoreRunId(reservation.id, score) !== body.predictionRunId) {
    return mockError(
      409,
      'PREDICTION_RESERVATION_MISMATCH',
      'La predicción indicada no corresponde a esta reserva',
    );
  }
  if (reservation.id === RETENTION_IDS.staleRun) return notEligible(['PREDICTION_NOT_LATEST']);
  const reasons = ineligibility(reservation, body.modelKey, now);
  if (reasons.length > 0) return notEligible(reasons);
  store.sequence += 1;
  const contact = buildRetentionContact(
    reservation,
    score,
    { contactId: String(store.sequence), contactedAt: now.toISOString() },
    now,
  );
  store.contacts.set(reservation.id, contact);
  return mockData({ ...contact, replayed: false }, 201);
}
