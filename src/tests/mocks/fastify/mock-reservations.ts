import {
  MOCK_RESERVATIONS,
  type MockReservation,
} from '@/tests/mocks/fastify/fixtures/reservations';
import { RETENTION_RESERVATIONS } from '@/tests/mocks/fastify/fixtures/retention';

/**
 * Reservas del backend SIMULADO: fuente principal sintética, escenarios de retención y reservas
 * incorporadas por importación. Las importadas viven solo en la memoria del proceso de prueba
 * (globalThis) y se descartan con `resetImportedReservations`.
 */
interface ImportedStore {
  reservations: Map<string, MockReservation>;
  batches: number;
}

const holder = globalThis as typeof globalThis & { __mockImported?: ImportedStore };

export function importedStore(): ImportedStore {
  holder.__mockImported ??= { reservations: new Map(), batches: 0 };
  return holder.__mockImported;
}

/** Solo pruebas: elimina las reservas importadas en el proceso. */
export function resetImportedReservations(): void {
  holder.__mockImported = undefined;
}

export function importedReservations(): MockReservation[] {
  return [...importedStore().reservations.values()];
}

/** Reservas de la «fuente principal» (colisión de identificadores al importar). */
export function sourceReservationIds(): Set<string> {
  return new Set([...MOCK_RESERVATIONS, ...RETENTION_RESERVATIONS].map((item) => item.id));
}

/** Todas las reservas visibles por los casos de uso que reciben un identificador. */
export function allMockReservations(): MockReservation[] {
  return [...MOCK_RESERVATIONS, ...RETENTION_RESERVATIONS, ...importedReservations()];
}

export function findMockReservation(id: string | undefined): MockReservation | undefined {
  return id === undefined ? undefined : allMockReservations().find((item) => item.id === id);
}
