import type {
  PriorityClient,
  RecordRetentionContactRequest,
} from '@/features/customer-retention/api/retention.contract';
import { PREDICTION_RUN_ID_PATTERN } from '@/features/operational-optimization/api/records.contract';
import {
  isKnownModelKey,
  resolveModelIdentity,
} from '@/features/prediction-models/model/model-identity';
import { relativeBandLabel } from '@/features/prediction-models/model/validation-messages';
import {
  formatAppointmentContext,
  formatClientLabel,
  formatClinicLabel,
  formatReservationLabel,
} from '@/features/reservations/model/labels';
import { buildDetailHref } from '@/features/reservations/model/list-url';
import {
  formatLimaDate,
  formatLimaDateTime,
  formatLimaTime,
  formatLimaWeekday,
} from '@/lib/dates/lima';
import { formatPercentage } from '@/lib/format/percentage';

/**
 * Fila del listado de clientes prioritarios: una por RESERVA (un cliente puede repetirse). La
 * estimación y la banda son SOLO del modelo elegido; nunca se usa el `riskLevel` operativo.
 */
export interface PriorityClientRowView {
  reservationId: string;
  clientId: string;
  detailHref: string;
  weekday: string;
  date: string;
  time: string;
  clinicLabel: string;
  modelLabel: string;
  /** p. ej. «62,00 %» (score exploratorio sin redondear en el backend). */
  estimateText: string;
  /** p. ej. «Alto»; null si el backend no devolvió banda. */
  bandLabel: string | null;
  imported: boolean;
  retentionStatus: PriorityClient['retention']['status'];
  retentionLabel: string;
  contactedAtText: string | null;
  /** Datos visibles en la confirmación (cliente, reserva, fecha, sede, modelo, estimación, banda). */
  confirmation: { term: string; value: string }[];
  /** Contexto accesible de la acción. */
  context: string;
  /** Cuerpo exacto del POST, o null si la fila no admite la acción. */
  contactRequest: RecordRetentionContactRequest | null;
}

/**
 * La acción solo se ofrece con gestión pendiente y con los datos que exige el contrato; el
 * backend sigue siendo la autoridad de la elegibilidad.
 */
function contactRequestOf(item: PriorityClient): RecordRetentionContactRequest | null {
  const { prediction } = item;
  if (item.retention.status !== 'PENDING') return null;
  if (!isKnownModelKey(prediction.modelKey)) return null;
  if (!PREDICTION_RUN_ID_PATTERN.test(prediction.predictionRunId)) return null;
  return {
    clientId: item.clientId,
    modelKey: prediction.modelKey,
    predictionRunId: prediction.predictionRunId,
  };
}

export function toPriorityClientRowView(
  item: PriorityClient,
  context: { backHref: string },
): PriorityClientRowView {
  const { prediction, retention } = item;
  const modelLabel = resolveModelIdentity(prediction.modelKey).label;
  const estimateText = formatPercentage(prediction.percentageNoShow);
  const bandLabel = prediction.experimentalRisk
    ? relativeBandLabel(prediction.experimentalRisk.level)
    : null;
  return {
    reservationId: item.reservationId,
    clientId: item.clientId,
    detailHref: buildDetailHref(item.reservationId, context.backHref),
    weekday: formatLimaWeekday(item.appointmentAt),
    date: formatLimaDate(item.appointmentAt),
    time: formatLimaTime(item.appointmentAt),
    clinicLabel: formatClinicLabel(item.clinicId),
    modelLabel,
    estimateText,
    bandLabel,
    imported: item.origin === 'IMPORT',
    retentionStatus: retention.status,
    retentionLabel: retention.statusLabel,
    contactedAtText: retention.contactedAt ? formatLimaDateTime(retention.contactedAt) : null,
    confirmation: [
      { term: 'Cliente', value: formatClientLabel(item.clientId) },
      { term: 'Reserva', value: formatReservationLabel(item.reservationId) },
      { term: 'Fecha y hora', value: formatLimaDateTime(item.appointmentAt) },
      { term: 'Sede', value: formatClinicLabel(item.clinicId) },
      { term: 'Modelo', value: modelLabel },
      { term: 'Estimación', value: estimateText },
      { term: 'Banda relativa', value: bandLabel ?? 'Sin banda' },
    ],
    context: `${formatClientLabel(item.clientId)} · ${formatAppointmentContext(item.reservationId, item)}`,
    contactRequest: contactRequestOf(item),
  };
}
