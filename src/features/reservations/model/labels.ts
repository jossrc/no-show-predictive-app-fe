import type { ExperimentalRiskLevel } from '@/features/reservation-risk/api/experimental-risk.contract';
import type { ReservationOrigin, ReservationStatus } from '@/features/reservations/api/contract';
import type { ListableStatus, SortField } from '@/features/reservations/model/list-query';
import { formatLimaDateTime } from '@/lib/dates/lima';

export const RESERVATION_STATUS_LABELS: Readonly<Record<ReservationStatus, string>> = {
  SCHEDULED: 'Programada',
  CANCELLED: 'Cancelada',
  PAST: 'Pasada',
};

export const STATUS_FILTER_LABELS: Readonly<Record<ListableStatus, string>> = {
  SCHEDULED: 'Programadas',
  CANCELLED: 'Canceladas',
};

export const SORT_FIELD_LABELS: Readonly<Record<SortField, string>> = {
  appointmentAt: 'Fecha de la cita',
  probabilityNoShow: 'Estimación',
  experimentalRisk: 'Banda relativa',
};

export const EXPERIMENTAL_RISK_LABELS: Readonly<Record<ExperimentalRiskLevel, string>> = {
  LOW: 'Banda relativa: Bajo',
  MEDIUM: 'Banda relativa: Medio',
  HIGH: 'Banda relativa: Alto',
};

/** Opciones del filtro: el campo ya indica que son bandas relativas. */
export const RELATIVE_BAND_OPTION_LABELS: Readonly<Record<ExperimentalRiskLevel, string>> = {
  LOW: 'Bajo',
  MEDIUM: 'Medio',
  HIGH: 'Alto',
};

export function formatRelativeBand(level: ExperimentalRiskLevel): string {
  return EXPERIMENTAL_RISK_LABELS[level];
}

export const STALE_CLASSIFICATION_TEXT =
  'La información de esta cita podría requerir actualización.';

export const RESCHEDULED_TEXT = 'Reprogramación detectada';

export const RESERVATION_ORIGIN_LABELS: Readonly<Record<ReservationOrigin, string>> = {
  SOURCE: 'Sistema de agendamiento',
  IMPORT: 'Importación de archivo',
};

/** Identificación discreta de las reservas incorporadas desde un archivo. */
export const IMPORTED_BADGE_TEXT = 'Importada';

export const IMPORTED_PREDICTION_NOTE =
  'Esta reserva se incorporó desde un archivo. Puede consultarse con normalidad, pero la estimación solo se calcula si existe evidencia suficiente del momento en que se reservó.';

export function formatReservationLabel(reservationId: string): string {
  return `Reserva #${reservationId}`;
}

/** El backend solo informa identificadores: nunca se inventan nombres de sedes ni clientes. */
export function formatClinicLabel(clinicId: number | string): string {
  return `Sede #${clinicId}`;
}

export function formatClientLabel(clientId: string): string {
  return `Cliente #${clientId}`;
}

/** «Reserva #… · 12 nov. 2026 · 3:00 p. m. · Sede #2» para confirmar acciones sobre una cita. */
export function formatAppointmentContext(
  reservationId: string,
  appointment: { appointmentAt: string; clinicId: number } | null,
): string {
  const parts = [formatReservationLabel(reservationId)];
  if (appointment) {
    parts.push(
      formatLimaDateTime(appointment.appointmentAt),
      formatClinicLabel(appointment.clinicId),
    );
  }
  return parts.join(' · ');
}
