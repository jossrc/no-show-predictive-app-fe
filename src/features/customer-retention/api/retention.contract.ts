import { z } from 'zod';

import {
  authorshipFields,
  envelopeSchema,
  predictionRunIdSchema,
  probabilitySchema,
} from '@/features/operational-optimization/api/records.contract';
import { MODEL_KEYS, modelKeySchema } from '@/features/prediction-models/api/contract';
import { experimentalRiskPolicySchema } from '@/features/reservation-risk/api/experimental-risk.contract';
import { scoreSummarySchema } from '@/features/reservation-risk/api/risk.contract';
import { reservationOriginSchema } from '@/features/reservations/api/contract';
import {
  decimalIdSchema,
  isoDateTimeSchema,
  nullableIsoDateTimeSchema,
  requestIdSchema,
} from '@/lib/api/schemas';

/**
 * Clientes prioritarios y gestión de retención:
 * `GET /retention/priority-clients`, `GET /retention/priority-clients/export` y
 * `POST /reservations/{reservationId}/retention-contacts`.
 * Fuente: `RetentionHttpSchemas.ts`, `ListPriorityClientsSchema.ts` y
 * `RecordRetentionContactSchema.ts` del backend.
 */

export const RETENTION_STATUSES = ['PENDING', 'CAMPAIGN_SENT'] as const;
export const retentionStatusSchema = z.enum(RETENTION_STATUSES);
export type RetentionStatus = z.infer<typeof retentionStatusSchema>;

export const PRIORITY_SORT_FIELDS = ['appointmentAt', 'probabilityNoShow'] as const;
export type PrioritySortField = (typeof PRIORITY_SORT_FIELDS)[number];

export const RETENTION_RULE_VERSION = 'retention_priority_v1';

/** Motivos de `retention_priority_v1` (409 RETENTION_NOT_ELIGIBLE, `details.reasons`). */
export const RETENTION_INELIGIBILITY_CODES = [
  'RESERVATION_NOT_SCHEDULED',
  'APPOINTMENT_NOT_FUTURE',
  'APPOINTMENT_OUTSIDE_RETENTION_WINDOW',
  'NOT_SCORED',
  'PREDICTION_NOT_LATEST',
  'EXPERIMENTAL_BAND_UNAVAILABLE',
  'PREDICTION_NOT_HIGH',
  'RESEARCH_POLICY_NOT_CURRENT',
] as const;

/** Estado de GESTIÓN por reserva: independiente del estado de la reserva y de la predicción. */
export const retentionSummarySchema = z.object({
  status: retentionStatusSchema,
  statusLabel: z.string(),
  contactId: z.string().nullable(),
  contactedAt: nullableIsoDateTimeSchema,
  contactModelKey: z.string().nullable(),
  contactPredictionRunId: z.string().nullable(),
});
export type RetentionSummary = z.infer<typeof retentionSummarySchema>;

/** Una fila por RESERVA: un cliente con varias citas elegibles aparece una vez por cita. */
export const priorityClientSchema = z.object({
  clientId: decimalIdSchema,
  reservationId: decimalIdSchema,
  clinicId: z.number().int(),
  appointmentAt: isoDateTimeSchema,
  reservationStatus: z.literal('SCHEDULED'),
  origin: reservationOriginSchema,
  importBatchId: z.string().nullable(),
  /** Último score persistido del modelo elegido (contrato compartido `ScoreSummarySchema`). */
  prediction: scoreSummarySchema,
  retention: retentionSummarySchema,
});
export type PriorityClient = z.infer<typeof priorityClientSchema>;

export const retentionWindowSchema = z.object({
  ruleVersion: z.literal(RETENTION_RULE_VERSION),
  hours: z.number().int(),
  startExclusive: isoDateTimeSchema,
  endInclusive: isoDateTimeSchema,
  timeZone: z.string(),
});
export type RetentionWindow = z.infer<typeof retentionWindowSchema>;

export const priorityClientListSchema = z.object({
  data: z.array(priorityClientSchema),
  pagination: z.object({ limit: z.number().int(), nextCursor: z.string().nullable() }),
  window: retentionWindowSchema,
  sort: z.object({
    field: z.string(),
    direction: z.string(),
    modelKey: z.string(),
    semantics: z.enum(['CHRONOLOGICAL', 'EXPLORATORY_SCORE_ORDER']),
  }),
  filters: z.object({
    clinicId: z.number().int().nullable(),
    retentionStatus: retentionStatusSchema.nullable(),
  }),
  /** true ⇒ el modelo no tiene política experimental vigente: lista vacía, no «sin riesgo». */
  experimentalClassificationUnavailable: z.boolean(),
  experimentalRiskPolicy: experimentalRiskPolicySchema.nullable(),
  riskPolicyStatus: z.string(),
  predictiveStoreAvailable: z.boolean(),
  requestId: requestIdSchema,
});
export type PriorityClientList = z.infer<typeof priorityClientListSchema>;

/** Cuerpo estricto del POST: el cliente NO envía fechas, riesgo, sede ni autor. */
export const recordRetentionContactRequestSchema = z
  .object({
    clientId: decimalIdSchema,
    modelKey: modelKeySchema,
    predictionRunId: predictionRunIdSchema,
  })
  .strict();
export type RecordRetentionContactRequest = z.infer<typeof recordRetentionContactRequestSchema>;

export const retentionContactSchema = z.object({
  contactId: decimalIdSchema,
  reservationId: decimalIdSchema,
  clientId: decimalIdSchema,
  clinicId: z.number().int(),
  appointmentAt: isoDateTimeSchema,
  retentionStatus: z.literal('CAMPAIGN_SENT'),
  retentionStatusLabel: z.string(),
  /** Hora del servidor al registrar (nunca del navegador). */
  contactedAt: isoDateTimeSchema,
  modelKey: z.enum(MODEL_KEYS),
  modelVersion: z.string(),
  predictionRunId: z.string(),
  riskBandAtContact: z.literal('HIGH'),
  probabilityNoShowAtContact: probabilitySchema,
  researchPolicyHash: z.string(),
  researchPolicyVersion: z.string(),
  scoredAt: isoDateTimeSchema,
  eligibilityRuleVersion: z.literal(RETENTION_RULE_VERSION),
  /** El sistema solo registra la gestión: nunca envía mensajes. */
  communicationSent: z.literal(false),
  ...authorshipFields,
});
export type RetentionContact = z.infer<typeof retentionContactSchema>;

/** 201 creado · 200 reintento idéntico (`replayed=true`, fecha original intacta). */
export const recordRetentionContactResponseSchema = envelopeSchema(
  retentionContactSchema.extend({ replayed: z.boolean() }),
);
export type RecordRetentionContactResponse = z.infer<
  typeof recordRetentionContactResponseSchema
>['data'];
