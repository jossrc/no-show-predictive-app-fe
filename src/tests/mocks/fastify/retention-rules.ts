import type { RetentionContact } from '@/features/customer-retention/api/retention.contract';
import {
  appointmentAt,
  mockExperimentalRisk,
  type MockReservation,
  type MockScore,
  toScoreSummary,
} from '@/tests/mocks/fastify/fixtures/reservations';
import { allMockReservations } from '@/tests/mocks/fastify/mock-reservations';
import { currentScores } from '@/tests/mocks/fastify/prediction-store';
import { mockError, type MockResponse } from '@/tests/mocks/fastify/responses';
import type { RetentionStore } from '@/tests/mocks/fastify/retention-store';

/**
 * Regla `retention_priority_v1` SIMULADA (misma definición que el backend): reserva programada,
 * cita en `(now, now + 72 h]` y último score del modelo elegido con banda experimental HIGH.
 * Clínicas especiales: 999 (no existe), 503 (fuente no disponible), 998 (sin política vigente)
 * y 997 (almacén predictivo no disponible).
 */
export const RETENTION_WINDOW_HOURS = 72;
export const MOCK_RETENTION_CLINICS = { noPolicy: '998', storeDown: '997' } as const;

const MODEL_KEYS = ['random_forest_full_v1', 'xgboost_full_v1'];
const FILTER_KEYS = ['modelKey', 'clinicId', 'retentionStatus', 'sort', 'direction'];

export interface RetentionFilters {
  modelKey: string;
  clinicId: string | null;
  retentionStatus: 'PENDING' | 'CAMPAIGN_SENT' | null;
  sort: 'appointmentAt' | 'probabilityNoShow';
  direction: 'asc' | 'desc';
}

const invalid = () =>
  mockError(400, 'REQUEST_VALIDATION_ERROR', 'La solicitud contiene datos inválidos');

const ALLOWED: Record<string, (value: string) => boolean> = {
  modelKey: (value) => MODEL_KEYS.includes(value),
  clinicId: (value) => /^[1-9][0-9]{0,8}$/.test(value),
  retentionStatus: (value) => value === 'PENDING' || value === 'CAMPAIGN_SENT',
  sort: (value) => value === 'appointmentAt' || value === 'probabilityNoShow',
  direction: (value) => value === 'asc' || value === 'desc',
  limit: (value) => /^\d{1,3}$/.test(value) && Number(value) >= 1 && Number(value) <= 100,
  cursor: (value) => /^[A-Za-z0-9_-]{1,512}$/.test(value),
  delimiter: (value) => value === 'comma' || value === 'semicolon',
};

export function isMockResponse(value: RetentionFilters | MockResponse): value is MockResponse {
  return 'status' in value;
}

/** Validación estricta del querystring (`additionalProperties: false`), como Fastify. */
export function parseRetentionFilters(
  params: URLSearchParams,
  extraKeys: readonly string[],
): RetentionFilters | MockResponse {
  const allowed = new Set([...FILTER_KEYS, ...extraKeys]);
  for (const [key, value] of params) {
    if (!allowed.has(key) || !ALLOWED[key]?.(value)) return invalid();
  }
  const clinicId = params.get('clinicId');
  if (clinicId === '999') return mockError(422, 'UNKNOWN_CLINIC', 'La sede no existe');
  if (clinicId === '503') {
    return mockError(503, 'SOURCE_DATA_UNAVAILABLE', 'Servicio temporalmente no disponible');
  }
  return {
    modelKey: params.get('modelKey') ?? 'random_forest_full_v1',
    clinicId,
    retentionStatus: (params.get('retentionStatus') as RetentionFilters['retentionStatus']) ?? null,
    sort: (params.get('sort') as RetentionFilters['sort']) ?? 'appointmentAt',
    direction: (params.get('direction') as RetentionFilters['direction']) ?? 'asc',
  };
}

export function retentionWindow(now: Date) {
  const end = new Date(now.getTime() + RETENTION_WINDOW_HOURS * 3_600_000);
  return {
    ruleVersion: 'retention_priority_v1',
    hours: RETENTION_WINDOW_HOURS,
    startExclusive: now.toISOString(),
    endInclusive: end.toISOString(),
    timeZone: 'America/Lima',
  };
}

export function latestScore(reservation: MockReservation, modelKey: string): MockScore | null {
  return currentScores(reservation).find((score) => score.model.key === modelKey) ?? null;
}

/** Motivos de inelegibilidad (vacío ⇒ prioritaria), con los códigos del backend. */
export function ineligibility(reservation: MockReservation, modelKey: string, now: Date): string[] {
  const reasons: string[] = [];
  const at = new Date(appointmentAt(reservation, now)).getTime();
  const end = now.getTime() + RETENTION_WINDOW_HOURS * 3_600_000;
  if (reservation.status !== 'SCHEDULED') reasons.push('RESERVATION_NOT_SCHEDULED');
  if (at <= now.getTime()) reasons.push('APPOINTMENT_NOT_FUTURE');
  else if (at > end) reasons.push('APPOINTMENT_OUTSIDE_RETENTION_WINDOW');
  const score = latestScore(reservation, modelKey);
  if (!score) return [...reasons, 'NOT_SCORED'];
  if (!score.experimentalLevel) return [...reasons, 'EXPERIMENTAL_BAND_UNAVAILABLE'];
  if (score.experimentalLevel !== 'HIGH') reasons.push('PREDICTION_NOT_HIGH');
  return reasons;
}

function compareRows(filters: RetentionFilters, now: Date) {
  const sign = filters.direction === 'desc' ? -1 : 1;
  return (a: MockReservation, b: MockReservation) => {
    const byProbability =
      filters.sort === 'probabilityNoShow'
        ? (latestScore(a, filters.modelKey)?.probability ?? 0) -
          (latestScore(b, filters.modelKey)?.probability ?? 0)
        : 0;
    const byDate = appointmentAt(a, now).localeCompare(appointmentAt(b, now));
    return sign * (byProbability || byDate || a.id.localeCompare(b.id));
  };
}

/** Todas las filas que cumplen la regla y los filtros, en el orden solicitado. */
export function priorityRows(
  filters: RetentionFilters,
  store: RetentionStore,
  now: Date,
): MockReservation[] {
  return allMockReservations()
    .filter((item) => ineligibility(item, filters.modelKey, now).length === 0)
    .filter((item) => filters.clinicId === null || String(item.clinicId) === filters.clinicId)
    .filter((item) => {
      if (filters.retentionStatus === null) return true;
      const contacted = store.contacts.has(item.id);
      return filters.retentionStatus === 'CAMPAIGN_SENT' ? contacted : !contacted;
    })
    .sort(compareRows(filters, now));
}

/** Estado de gestión derivado de la presencia de un registro (PENDING = sin registro). */
function retentionSummary(contact: RetentionContact | null) {
  if (!contact) {
    return {
      status: 'PENDING',
      statusLabel: 'Gestión pendiente',
      contactId: null,
      contactedAt: null,
      contactModelKey: null,
      contactPredictionRunId: null,
    };
  }
  return {
    status: 'CAMPAIGN_SENT',
    statusLabel: 'Campaña de retención enviada',
    contactId: contact.contactId,
    contactedAt: contact.contactedAt,
    contactModelKey: contact.modelKey,
    contactPredictionRunId: contact.predictionRunId,
  };
}

/** Banda compacta del listado (`ExperimentalRiskSummarySchema`, sin umbrales). */
function compactBand(score: MockScore) {
  const band = mockExperimentalRisk(score);
  if (!band) return null;
  const { level, label, status, policyId, policyVersion, policyHash } = band;
  return { level, label, status, policyId, policyVersion, policyHash };
}

/** Fila del listado con el contrato `PriorityClientItemSchema`. */
export function priorityClientBody(
  reservation: MockReservation,
  modelKey: string,
  store: RetentionStore,
  now: Date,
) {
  const score = latestScore(reservation, modelKey);
  if (!score) throw new Error('Fila prioritaria sin score');
  return {
    clientId: reservation.clientId,
    reservationId: reservation.id,
    clinicId: reservation.clinicId,
    appointmentAt: appointmentAt(reservation, now),
    reservationStatus: 'SCHEDULED',
    origin: reservation.origin ?? 'SOURCE',
    importBatchId: reservation.importBatchId ?? null,
    prediction: {
      ...toScoreSummary(reservation.id, score, now),
      experimentalRisk: compactBand(score),
    },
    retention: retentionSummary(store.contacts.get(reservation.id) ?? null),
  };
}
