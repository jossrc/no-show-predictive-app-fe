import { z } from 'zod';

import {
  PRIORITY_SORT_FIELDS,
  RETENTION_STATUSES,
} from '@/features/customer-retention/api/retention.contract';
import type { RetentionFilters } from '@/features/customer-retention/model/query';
import { MODEL_KEYS } from '@/features/prediction-models/api/contract';
import { isValidClinicId, SORT_DIRECTIONS } from '@/features/reservations/model/list-query';

/** Valor del selector «Todos los estados» (el backend recibe la ausencia del parámetro). */
export const ALL_STATUSES = 'ALL';

/**
 * Filtros de «Retención de clientes». Replican las reglas del contrato para dar mensajes
 * inmediatos (sede numérica, valores admitidos); el backend sigue siendo la autoridad.
 */
export const retentionFiltersSchema = z.object({
  modelKey: z.enum(MODEL_KEYS),
  clinicId: z
    .string()
    .trim()
    .refine(
      (value) => value === '' || isValidClinicId(value),
      'Ingresa el número de sede (por ejemplo, 11).',
    ),
  retentionStatus: z.enum([ALL_STATUSES, ...RETENTION_STATUSES]),
  sort: z.enum(PRIORITY_SORT_FIELDS),
  direction: z.enum(SORT_DIRECTIONS),
  // 1–100 según contrato; la URL puede traer un tamaño válido fuera de las opciones habituales.
  limit: z
    .string()
    .regex(/^\d{1,3}$/)
    .refine((value) => Number(value) >= 1 && Number(value) <= 100),
});

export type RetentionFiltersForm = z.input<typeof retentionFiltersSchema>;

export function toRetentionFormValues(filters: RetentionFilters): RetentionFiltersForm {
  return {
    ...filters,
    clinicId: filters.clinicId ?? '',
    retentionStatus: filters.retentionStatus ?? ALL_STATUSES,
    limit: String(filters.limit),
  };
}

export function toRetentionFilters(
  values: z.output<typeof retentionFiltersSchema>,
): RetentionFilters {
  return {
    ...values,
    clinicId: values.clinicId === '' ? null : values.clinicId,
    retentionStatus: values.retentionStatus === ALL_STATUSES ? null : values.retentionStatus,
    limit: Number(values.limit),
  };
}
