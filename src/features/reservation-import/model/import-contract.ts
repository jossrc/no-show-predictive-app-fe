/**
 * Contrato de archivo `reservation_import_v1` (encabezados verificados contra
 * `ReservationImportContract.ts` del backend). Es un contrato propio de la aplicación, no el
 * formato oficial de exportación del sistema de agendamiento.
 */
export const IMPORT_CONTRACT_VERSION = 'reservation_import_v1';

export const REQUIRED_IMPORT_COLUMNS = [
  'DiaryGID',
  'DiaryGClientID',
  'DiaryGClinicID',
  'DiaryGDate',
  'DiaryGStart',
  'DiaryGCreated',
  'DiaryGNotAttended',
  'DiaryZoneIDs',
  'cantidad_reprogramaciones',
] as const;

export const OPTIONAL_IMPORT_COLUMNS = [
  'DiaryGEnd',
  'DiaryGFWA',
  'DiaryGDelayed',
  'DiaryGLocked',
  'DiaryGTags',
] as const;

/** Plantillas sintéticas: copias exactas de `docs/reservation-import-and-retention/templates/`. */
export const IMPORT_TEMPLATES = [
  {
    format: 'CSV',
    href: '/templates/reservation_import_v1_template.csv',
    filename: 'reservation_import_v1_template.csv',
  },
  {
    format: 'Excel (.xlsx)',
    href: '/templates/reservation_import_v1_template.xlsx',
    filename: 'reservation_import_v1_template.xlsx',
  },
] as const;

export const IMPORT_INSTRUCTIONS = [
  'Cada fila corresponde a una reserva.',
  'Las fechas y horas se expresan en horario de Lima.',
  'Los identificadores largos deben conservarse como texto (en Excel, formato de celda Texto).',
  'Clientes, sedes y servicios deben existir en el sistema de agendamiento.',
  'No se admiten fórmulas, macros ni vínculos o contenido externo.',
] as const;
