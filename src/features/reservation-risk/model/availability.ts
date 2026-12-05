import type { PredictionAvailability } from '@/features/reservation-risk/api/risk.contract';

/** Mensajes para el trabajador: estados funcionales esperados, no errores. */
export const AVAILABILITY_MESSAGES: Readonly<
  Record<Exclude<PredictionAvailability, 'AVAILABLE_EXPLORATORY'>, { title: string; text: string }>
> = {
  NOT_SCORED: {
    title: 'Aún no hay una estimación',
    text: 'Puedes calcularla ahora con los modelos disponibles.',
  },
  NOT_SCORABLE: {
    title: 'Estimación no disponible',
    text: 'No contamos con información suficiente para calcular una estimación para esta cita.',
  },
};
