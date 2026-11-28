import type { RetentionContact } from '@/features/customer-retention/api/retention.contract';
import {
  appointmentAt,
  type MockReservation,
  type MockScore,
  scoreRunId,
  scoreScoredAt,
} from '@/tests/mocks/fastify/fixtures/base';
import {
  RETENTION_RESERVATIONS,
  SEEDED_RETENTION_CONTACTS,
} from '@/tests/mocks/fastify/fixtures/retention';

/**
 * Registros de retención SIMULADOS (uno por reserva). Viven solo en la memoria del proceso de
 * prueba: los POST simulados persisten aquí para que el listado posterior muestre el nuevo estado.
 */
export interface RetentionStore {
  contacts: Map<string, RetentionContact>;
  sequence: number;
}

const holder = globalThis as typeof globalThis & { __mockRetention?: RetentionStore };

export function researchPolicyHash(modelKey: string): string {
  return (modelKey === 'random_forest_full_v1' ? 'a' : 'b').repeat(64);
}

export function buildRetentionContact(
  reservation: MockReservation,
  score: MockScore,
  ids: { contactId: string; contactedAt: string },
  now: Date,
): RetentionContact {
  return {
    contactId: ids.contactId,
    reservationId: reservation.id,
    clientId: reservation.clientId,
    clinicId: reservation.clinicId,
    appointmentAt: appointmentAt(reservation, now),
    retentionStatus: 'CAMPAIGN_SENT',
    retentionStatusLabel: 'Campaña de retención enviada',
    contactedAt: ids.contactedAt,
    modelKey: score.model.key,
    modelVersion: `${score.model.key}:${score.model.hash}`,
    predictionRunId: scoreRunId(reservation.id, score),
    riskBandAtContact: 'HIGH',
    probabilityNoShowAtContact: score.probability,
    researchPolicyHash: researchPolicyHash(score.model.key),
    researchPolicyVersion: 'synthetic-research-v2',
    scoredAt: scoreScoredAt(score, now),
    eligibilityRuleVersion: 'retention_priority_v1',
    communicationSent: false,
    actorKind: 'INTERNAL_SERVICE',
    actorUserId: null,
  };
}

/** Almacén nuevo con el contacto semilla (registrado tres horas antes de «ahora»). */
export function seededRetentionStore(now: Date): RetentionStore {
  const store: RetentionStore = { contacts: new Map(), sequence: 500 };
  for (const seed of SEEDED_RETENTION_CONTACTS) {
    const reservation = RETENTION_RESERVATIONS.find((item) => item.id === seed.reservationId);
    const score = reservation?.scores.find((item) => item.model === seed.model);
    if (!reservation || !score) continue;
    const contactedAt = new Date(now.getTime() - 3 * 3_600_000).toISOString();
    store.contacts.set(
      reservation.id,
      buildRetentionContact(reservation, score, { contactId: '401', contactedAt }, now),
    );
  }
  return store;
}

export function retentionStore(now: Date): RetentionStore {
  holder.__mockRetention ??= seededRetentionStore(now);
  return holder.__mockRetention;
}

/** Solo pruebas: vuelve al estado sembrado. */
export function resetRetentionStore(): void {
  holder.__mockRetention = undefined;
}
