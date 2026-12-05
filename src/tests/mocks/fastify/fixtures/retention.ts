import { type MockReservation, RF, XGB } from '@/tests/mocks/fastify/fixtures/base';

/**
 * Escenarios SINTÉTICOS de «Retención de clientes». Las citas de los días 1 y 2 siempre caen en
 * la ventana móvil de 72 horas (cualquiera sea la hora actual); la del día 4 siempre queda fuera.
 * Se resuelven en el detalle y en la retención, pero no se agregan al listado de reservas para no
 * alterar sus escenarios deterministas.
 */
export const RETENTION_IDS = {
  pendingRf: '900000000003101',
  sameClientLater: '900000000003102',
  contacted: '900000000003103',
  xgbOnly: '900000000003104',
  imported: '900000000003105',
  staleRun: '900000000003106',
  outsideWindow: '900000000003107',
  cancelled: '900000000003108',
} as const;

/** Cliente con dos citas próximas elegibles: aparece una vez por cada reserva. */
export const REPEATED_CLIENT_ID = '900000000004001';

export const RETENTION_IMPORT_BATCH_ID = '6f0d8a52-6b0e-4b8f-9a63-2d7b8f2a1c11';

const scheduled = (
  id: string,
  clientId: string,
  clinicId: number,
  dayOffset: number,
  time: string,
) => ({
  id,
  clientId,
  clinicId,
  dayOffset,
  time,
  status: 'SCHEDULED' as const,
  availability: 'AVAILABLE_EXPLORATORY' as const,
  reasons: [],
});

export const RETENTION_RESERVATIONS: readonly MockReservation[] = [
  {
    ...scheduled(RETENTION_IDS.pendingRf, REPEATED_CLIENT_ID, 7, 1, '09:30'),
    scores: [
      { model: RF, probability: 0.71, experimentalLevel: 'HIGH' },
      { model: XGB, probability: 0.44, experimentalLevel: 'MEDIUM' },
    ],
  },
  {
    ...scheduled(RETENTION_IDS.sameClientLater, REPEATED_CLIENT_ID, 11, 2, '16:00'),
    scores: [
      { model: RF, probability: 0.64, experimentalLevel: 'HIGH' },
      { model: XGB, probability: 0.82, experimentalLevel: 'HIGH' },
    ],
  },
  {
    ...scheduled(RETENTION_IDS.contacted, '900000000004002', 7, 1, '15:00'),
    scores: [
      { model: RF, probability: 0.58, experimentalLevel: 'HIGH' },
      { model: XGB, probability: 0.77, experimentalLevel: 'HIGH' },
    ],
  },
  {
    ...scheduled(RETENTION_IDS.xgbOnly, '900000000004003', 2, 2, '11:00'),
    scores: [
      { model: RF, probability: 0.38, experimentalLevel: 'MEDIUM' },
      { model: XGB, probability: 0.69, experimentalLevel: 'HIGH' },
    ],
  },
  {
    ...scheduled(RETENTION_IDS.imported, '900000000004004', 2, 1, '18:00'),
    origin: 'IMPORT',
    importBatchId: RETENTION_IMPORT_BATCH_ID,
    scores: [
      { model: RF, probability: 0.66, experimentalLevel: 'HIGH' },
      { model: XGB, probability: 0.21, experimentalLevel: 'LOW' },
    ],
  },
  {
    // Al registrar, el backend simulado informa que existe una estimación más reciente.
    ...scheduled(RETENTION_IDS.staleRun, '900000000004005', 7, 2, '10:00'),
    scores: [
      { model: RF, probability: 0.61, experimentalLevel: 'HIGH' },
      { model: XGB, probability: 0.4, experimentalLevel: 'MEDIUM' },
    ],
  },
  {
    ...scheduled(RETENTION_IDS.outsideWindow, '900000000004006', 7, 4, '10:00'),
    scores: [{ model: RF, probability: 0.74, experimentalLevel: 'HIGH' }],
  },
  {
    ...scheduled(RETENTION_IDS.cancelled, '900000000004007', 7, 1, '12:00'),
    status: 'CANCELLED',
    availability: 'NOT_SCORABLE',
    reasons: ['RESERVATION_NOT_SCHEDULED'],
    scores: [{ model: RF, probability: 0.8, experimentalLevel: 'HIGH' }],
  },
];

/** Contacto semilla: la reserva ya tiene la campaña registrada con Random Forest. */
export const SEEDED_RETENTION_CONTACTS = [{ reservationId: RETENTION_IDS.contacted, model: RF }];
