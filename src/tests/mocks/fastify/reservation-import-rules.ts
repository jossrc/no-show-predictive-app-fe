/**
 * Reglas por fila SIMULADAS del contrato `reservation_import_v1` (subconjunto suficiente para
 * ejercitar la interfaz: identificadores, sede, fecha, hora, indicadores, duplicados y colisiones).
 * No sustituye la validación del backend; solo pruebas.
 */
export const REQUIRED_COLUMNS = [
  'DiaryGID',
  'DiaryGClientID',
  'DiaryGClinicID',
  'DiaryGDate',
  'DiaryGStart',
  'DiaryGCreated',
  'DiaryGNotAttended',
  'DiaryZoneIDs',
  'cantidad_reprogramaciones',
];
export const OPTIONAL_COLUMNS = [
  'DiaryGEnd',
  'DiaryGFWA',
  'DiaryGDelayed',
  'DiaryGLocked',
  'DiaryGTags',
];

export const ROW_MESSAGES: Record<string, string> = {
  REQUIRED_VALUE_MISSING: 'Falta un valor obligatorio',
  INVALID_IDENTIFIER:
    'Identificador inválido: entero positivo de hasta 18 dígitos sin ceros a la izquierda (guárdelo como texto en Excel)',
  INVALID_CLINIC_ID: 'Sede inválida: entero positivo de hasta 9 dígitos',
  INVALID_DATE: 'Fecha inválida: use YYYY-MM-DD o DD/MM/YYYY',
  INVALID_TIME: 'Hora inválida: use HH:MM o HH:MM:SS (24 horas)',
  INVALID_FLAG: 'Indicador inválido: se admite 0 o -1',
  INVALID_RESCHEDULE_COUNT: 'Cantidad de reprogramaciones inválida: entero entre 0 y 1000',
  INVALID_SERVICE_LIST: 'Servicios inválidos: IDs de producto separados por "|", entre 1 y 50',
  INVALID_COLUMN_COUNT: 'La fila tiene más columnas que la cabecera',
  APPOINTMENT_NOT_FUTURE: 'La cita no es futura respecto del momento de procesamiento',
  DUPLICATE_ROW_IN_FILE:
    'La reserva ya aparece en una fila anterior del archivo con los mismos datos',
  RESERVATION_EXISTS_IN_SOURCE: 'La reserva ya existe en el sistema de agendamiento de origen',
  ALREADY_IMPORTED: 'La reserva ya fue incorporada en un lote anterior con los mismos datos',
  UNKNOWN_CLINIC: 'La sede no existe',
};

const DECIMAL_ID = /^[1-9][0-9]{0,17}$/;
const KNOWN_CLINICS = new Set(['1', '2', '5', '7', '11']);

export interface RowError {
  code: string;
  field: string | null;
}

export type Row = Record<string, string>;

function dateOf(value: string): string | null {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const latam = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (iso) return value;
  return latam ? `${latam[3]}-${latam[2]}-${latam[1]}` : null;
}

/** Cita en hora de Lima (UTC−5, sin horario de verano) o null si la fecha u hora no son válidas. */
export function appointmentInstant(row: Row): string | null {
  const date = dateOf(row.DiaryGDate ?? '');
  const time = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(row.DiaryGStart ?? '');
  if (!date || !time) return null;
  const instant = new Date(`${date}T${time[1]}:${time[2]}:00-05:00`);
  return Number.isNaN(instant.getTime()) ? null : instant.toISOString();
}

const FIELD_RULES: ReadonlyArray<[string, (value: string) => string | null]> = [
  ['DiaryGID', (value) => (DECIMAL_ID.test(value) ? null : 'INVALID_IDENTIFIER')],
  ['DiaryGClientID', (value) => (DECIMAL_ID.test(value) ? null : 'INVALID_IDENTIFIER')],
  [
    'DiaryGClinicID',
    (value) =>
      !/^[1-9][0-9]{0,8}$/.test(value)
        ? 'INVALID_CLINIC_ID'
        : KNOWN_CLINICS.has(value)
          ? null
          : 'UNKNOWN_CLINIC',
  ],
  ['DiaryGDate', (value) => (dateOf(value) ? null : 'INVALID_DATE')],
  ['DiaryGStart', (value) => (/^\d{2}:\d{2}(:\d{2})?$/.test(value) ? null : 'INVALID_TIME')],
  ['DiaryGNotAttended', (value) => (value === '0' || value === '-1' ? null : 'INVALID_FLAG')],
  [
    'DiaryZoneIDs',
    (value) =>
      value.split('|').every((id) => DECIMAL_ID.test(id.trim())) ? null : 'INVALID_SERVICE_LIST',
  ],
  [
    'cantidad_reprogramaciones',
    (value) =>
      /^\d{1,4}$/.test(value) && Number(value) <= 1000 ? null : 'INVALID_RESCHEDULE_COUNT',
  ],
];

export interface RowContext {
  now: Date;
  sourceIds: Set<string>;
  importedIds: Set<string>;
  seenInFile: Set<string>;
}

function fieldErrors(row: Row): RowError[] {
  const errors: RowError[] = [];
  for (const column of REQUIRED_COLUMNS) {
    const value = row[column]?.trim() ?? '';
    const rule = FIELD_RULES.find(([name]) => name === column)?.[1];
    const code = value === '' ? 'REQUIRED_VALUE_MISSING' : (rule?.(value) ?? null);
    if (code) errors.push({ code, field: column });
  }
  return errors;
}

/** Duplicado en el archivo, colisión con la fuente principal o reserva ya incorporada. */
function identityError(id: string, context: RowContext): RowError | null {
  const code = context.seenInFile.has(id)
    ? 'DUPLICATE_ROW_IN_FILE'
    : context.sourceIds.has(id)
      ? 'RESERVATION_EXISTS_IN_SOURCE'
      : context.importedIds.has(id)
        ? 'ALREADY_IMPORTED'
        : null;
  context.seenInFile.add(id);
  return code ? { code, field: 'DiaryGID' } : null;
}

/** Errores de una fila (vacío ⇒ aceptada). Una fila puede acumular varios motivos. */
export function rowErrors(
  row: Row,
  cellCount: number,
  headerCount: number,
  context: RowContext,
): RowError[] {
  if (cellCount > headerCount) return [{ code: 'INVALID_COLUMN_COUNT', field: null }];
  const errors = fieldErrors(row);
  const instant = appointmentInstant(row);
  if (instant && new Date(instant).getTime() <= context.now.getTime()) {
    errors.push({ code: 'APPOINTMENT_NOT_FUTURE', field: 'DiaryGDate' });
  }
  const identity = identityError(row.DiaryGID ?? '', context);
  return identity ? [...errors, identity] : errors;
}
