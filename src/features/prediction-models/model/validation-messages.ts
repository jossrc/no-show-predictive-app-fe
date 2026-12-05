import type { z } from 'zod';

import type { ExperimentalRiskLevel } from '@/features/reservation-risk/api/experimental-risk.contract';
import type { riskPolicyStatusSchema } from '@/lib/api/schemas';

/**
 * Textos de la interfaz asociados al estado de validación y disponibilidad de los modelos.
 * Es la única fuente de estos mensajes: los componentes no los redactan.
 *
 * Los textos dependientes del estado de la política de riesgo se eligen con
 * `CURRENT_RISK_POLICY_STATUS`, alineado con el `riskPolicyStatus` que informa el backend. Mientras
 * el backend no informe `approved`, se mantiene `pending_validation`: nunca se presenta como
 * aprobada una política que no lo está. Al aprobarse, solo cambia ese valor en este archivo.
 */

export type RiskPolicyStatus = z.infer<typeof riskPolicyStatusSchema>;

export const CURRENT_RISK_POLICY_STATUS: RiskPolicyStatus = 'pending_validation';

export interface ValidationMessages {
  /** Aviso junto a la banda «Alto» en listados y acciones (retención y sobreasignación). */
  highBandNotice: string;
}

const MESSAGES: Readonly<Record<RiskPolicyStatus, ValidationMessages>> = {
  pending_validation: {
    highBandNotice:
      'La banda «Alto» reúne las estimaciones más altas del modelo elegido y orienta la priorización; no es una certeza de inasistencia.',
  },
  approved: {
    highBandNotice:
      'La banda «Alto» identifica las reservas con mayor riesgo según la política vigente; no es una certeza de inasistencia.',
  },
};

export function validationMessages(
  status: RiskPolicyStatus = CURRENT_RISK_POLICY_STATUS,
): ValidationMessages {
  return MESSAGES[status];
}

/** Etiqueta visible de cada banda. Nunca se muestra el `label` técnico del backend. */
export const RELATIVE_BAND_LABELS: Readonly<Record<ExperimentalRiskLevel, string>> = {
  LOW: 'Bajo',
  MEDIUM: 'Medio',
  HIGH: 'Alto',
};

export function relativeBandLabel(level: ExperimentalRiskLevel): string {
  return RELATIVE_BAND_LABELS[level];
}

/** El modelo elegido no tiene una política de bandas vigente: no se clasifica. */
export function bandPolicyUnavailable(model: string): { title: string; description: string } {
  return {
    title: 'Clasificación por bandas no disponible',
    description: `No hay una política de bandas vigente para ${model}, por lo que no es posible identificar clientes prioritarios con este modelo. Esto no significa que no haya reservas con riesgo alto.`,
  };
}

/** Motivos de no elegibilidad ligados a la banda (códigos del backend). */
export const RELATIVE_BAND_REASON_MESSAGES: Readonly<Record<string, string>> = {
  EXPERIMENTAL_BAND_UNAVAILABLE: 'La estimación no tiene una banda relativa asignada',
  PREDICTION_NOT_HIGH: 'La banda relativa de la estimación no es Alta',
  RESEARCH_POLICY_NOT_CURRENT:
    'La estimación corresponde a una política de bandas que ya no está vigente',
};

/** Texto de un motivo: el propio si el código es de banda; si no, el mensaje del backend. */
export function reasonMessage(reason: { code: string; message: string }): string {
  return RELATIVE_BAND_REASON_MESSAGES[reason.code] ?? reason.message;
}

/** Comparación GUARDADA entre la estimación y el resultado observado de la cita. */
export const OUTCOME_COMPARISON = {
  thresholdLabel: 'Umbral de comparación',
  note: 'La comparación usa un umbral de referencia fijo, distinto de las bandas Alto, Medio y Bajo. Describe lo ocurrido en cada cita; no es una evaluación del desempeño del modelo.',
} as const;

/** Disponibilidad del servicio de predicción (diagnóstico de desarrollo). */
export const ML_SERVICE_STATUS_LABELS = {
  unverified: 'Sin verificar',
  ok: 'Disponible',
  disabled: 'Deshabilitado en el backend',
  error: 'No disponible',
} as const;
