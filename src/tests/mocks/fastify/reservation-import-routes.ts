import type { MockReservation } from '@/tests/mocks/fastify/fixtures/base';
import { importedStore, sourceReservationIds } from '@/tests/mocks/fastify/mock-reservations';
import {
  appointmentInstant,
  OPTIONAL_COLUMNS,
  REQUIRED_COLUMNS,
  type Row,
  ROW_MESSAGES,
  type RowError,
  rowErrors,
} from '@/tests/mocks/fastify/reservation-import-rules';
import { mockData, mockError, type MockResponse } from '@/tests/mocks/fastify/responses';

/**
 * `POST /api/v1/reservation-imports` SIMULADO: recibe el `FormData` real enviado por el cliente
 * HTTP, aplica los errores de archivo del contrato y un subconjunto de reglas por fila, y guarda
 * en memoria las reservas aceptadas (aparecen en el listado y el detalle con `origin = IMPORT`).
 * Un `.xlsx` no se interpreta: se procesa como la plantilla sintética. Solo pruebas.
 */
export const RESERVATION_IMPORTS_PATH = '/api/v1/reservation-imports';
export const MOCK_IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export const MOCK_IMPORT_MAX_ROWS = 5000;

const TEMPLATE_CSV = [
  'DiaryGID,DiaryGClientID,DiaryGClinicID,DiaryGDate,DiaryGStart,DiaryGEnd,DiaryGCreated,DiaryGNotAttended,DiaryGFWA,DiaryZoneIDs,cantidad_reprogramaciones,DiaryGDelayed,DiaryGLocked,DiaryGTags',
  '900000000951001,900000000952001,1,2026-12-01,10:00,10:40,2026-11-20 09:15,0,0,900101,0,0,0,',
  '900000000951002,900000000952002,2,2026-12-01,16:30,,2026-11-21 18:05,0,,900101|900102,1,0,0,',
  '900000000951003,900000000952001,1,2026-12-02,09:00,09:30,2026-11-22 11:00,-1,-1,900103,0,0,0,',
].join('\n');

const FILE_MESSAGES: Record<string, string> = {
  IMPORT_FILE_REQUIRED: 'Adjunte un archivo en el campo "file" (multipart/form-data)',
  UNSUPPORTED_FILE_FORMAT: 'Formato no admitido: solo CSV (.csv) o Excel (.xlsx)',
  FILE_CONTENT_MISMATCH: 'El contenido del archivo no corresponde a su extensión',
  EMPTY_FILE: 'El archivo está vacío',
  INVALID_FILE_ENCODING: 'El archivo CSV debe estar codificado en UTF-8',
  MISSING_REQUIRED_COLUMNS: 'Faltan columnas obligatorias del contrato de importación',
  DUPLICATE_COLUMNS: 'La cabecera contiene columnas repetidas',
  NO_DATA_ROWS: 'El archivo no contiene filas de datos',
  TOO_MANY_ROWS: 'El archivo supera la cantidad máxima de filas por lote',
};

const STATUS_LABELS = {
  COMPLETED: 'Procesado: todas las filas fueron incorporadas',
  COMPLETED_WITH_REJECTIONS: 'Procesado con filas rechazadas',
  NO_ROWS_ACCEPTED: 'Procesado sin filas incorporadas',
} as const;

const NOTICE =
  'La importación no genera predicciones. Las estimaciones se solicitan explícitamente con POST /api/v1/reservations/{reservationId}/predictions; la elegibilidad predictiva se evalúa con la evidencia disponible (puede resultar NOT_SCORABLE).';

const fileError = (code: string, details?: Record<string, unknown>) =>
  mockError(422, code, FILE_MESSAGES[code] ?? code, details);

interface Table {
  headers: string[];
  rows: string[][];
}

function readTable(text: string): Table {
  const lines = text
    .replace(/^﻿/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '');
  const delimiter = (lines[0] ?? '').includes(';') ? ';' : ',';
  const cells = lines.map((line) => line.split(delimiter).map((cell) => cell.trim()));
  return { headers: cells[0] ?? [], rows: cells.slice(1) };
}

async function readFile(file: File): Promise<Table | MockResponse> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const name = file.name.toLowerCase();
  if (!name.endsWith('.csv') && !name.endsWith('.xlsx'))
    return fileError('UNSUPPORTED_FILE_FORMAT');
  if (bytes.length === 0) return fileError('EMPTY_FILE');
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (name.endsWith('.xlsx') !== isZip) return fileError('FILE_CONTENT_MISMATCH');
  if (isZip) return readTable(TEMPLATE_CSV);
  try {
    return readTable(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return fileError('INVALID_FILE_ENCODING');
  }
}

function checkHeaders(table: Table): MockResponse | null {
  const known = new Map(
    [...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS].map((name) => [name.toLowerCase(), name]),
  );
  const names = table.headers.map((header) => known.get(header.toLowerCase()) ?? header);
  const duplicated = names.filter((name, index) => names.indexOf(name) !== index);
  if (duplicated.length > 0)
    return fileError('DUPLICATE_COLUMNS', { columns: [...new Set(duplicated)] });
  const missing = REQUIRED_COLUMNS.filter((name) => !names.includes(name));
  if (missing.length > 0) return fileError('MISSING_REQUIRED_COLUMNS', { columns: missing });
  if (table.rows.length === 0) return fileError('NO_DATA_ROWS');
  if (table.rows.length > MOCK_IMPORT_MAX_ROWS)
    return fileError('TOO_MANY_ROWS', { maxRows: MOCK_IMPORT_MAX_ROWS });
  table.headers = names;
  return null;
}

function toRow(headers: string[], cells: string[]): Row {
  return Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? '']));
}

function toReservation(row: Row, batchId: string): MockReservation {
  const rescheduled = Number(row.cantidad_reprogramaciones) > 0;
  const reasons = rescheduled
    ? [
        'RESCHEDULED_WITHOUT_ORIGINAL_SNAPSHOT',
        'SCHEDULED_SERVICES_NOT_POINT_IN_TIME',
        'HISTORY_COVERAGE_INCOMPLETE',
      ]
    : ['HISTORY_COVERAGE_INCOMPLETE'];
  const created = (row.DiaryGCreated ?? '').replace(' ', 'T');
  return {
    id: row.DiaryGID ?? '',
    clientId: row.DiaryGClientID ?? '',
    clinicId: Number(row.DiaryGClinicID),
    dayOffset: 0,
    time: '00:00',
    status: row.DiaryGNotAttended === '-1' ? 'CANCELLED' : 'SCHEDULED',
    availability: 'NOT_SCORABLE',
    reasons,
    scores: [],
    rescheduled,
    origin: 'IMPORT',
    importBatchId: batchId,
    fixedAppointmentAt: appointmentInstant(row) ?? undefined,
    fixedBookingCreatedAt: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(created)
      ? new Date(`${created.slice(0, 16)}:00-05:00`).toISOString()
      : undefined,
  };
}

async function sha256(file: File): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function summarize(rejections: Array<{ errors: RowError[] }>) {
  const counts = new Map<string, number>();
  for (const rejection of rejections) {
    for (const code of new Set(rejection.errors.map((error) => error.code))) {
      counts.set(code, (counts.get(code) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([code, rows]) => ({ code, message: ROW_MESSAGES[code] ?? code, rows }));
}

async function processTable(table: Table, file: File, now: Date): Promise<MockResponse> {
  const store = importedStore();
  store.batches += 1;
  const batchId = `00000000-0000-4000-9000-${String(store.batches).padStart(12, '0')}`;
  const context = {
    now,
    sourceIds: sourceReservationIds(),
    importedIds: new Set(store.reservations.keys()),
    seenInFile: new Set<string>(),
  };
  const accepted: Array<{ rowNumber: number; reservationId: string }> = [];
  const rejected: Array<{ rowNumber: number; reservationId: string | null; errors: RowError[] }> =
    [];
  table.rows.forEach((cells, index) => {
    const row = toRow(table.headers, cells);
    const errors = rowErrors(row, cells.length, table.headers.length, context);
    const rowNumber = index + 2;
    if (errors.length > 0) {
      rejected.push({ rowNumber, reservationId: row.DiaryGID || null, errors });
      return;
    }
    store.reservations.set(row.DiaryGID ?? '', toReservation(row, batchId));
    accepted.push({ rowNumber, reservationId: row.DiaryGID ?? '' });
  });
  const status =
    rejected.length === 0
      ? 'COMPLETED'
      : accepted.length === 0
        ? 'NO_ROWS_ACCEPTED'
        : 'COMPLETED_WITH_REJECTIONS';
  const known = new Set([...REQUIRED_COLUMNS, ...OPTIONAL_COLUMNS]);
  return mockData(
    {
      batchId,
      contractVersion: 'reservation_import_v1',
      fileFormat: file.name.toLowerCase().endsWith('.xlsx') ? 'XLSX' : 'CSV',
      fileSha256: await sha256(file),
      fileSizeBytes: file.size,
      status,
      statusLabel: STATUS_LABELS[status],
      processedAt: now.toISOString(),
      totalRows: table.rows.length,
      acceptedRows: accepted.length,
      rejectedRows: rejected.length,
      acceptedReservations: accepted,
      rejectedRowDetails: rejected.map((item) => ({
        ...item,
        errors: item.errors.map((error) => ({
          ...error,
          message: ROW_MESSAGES[error.code] ?? error.code,
        })),
      })),
      rejectionSummary: summarize(rejected),
      ignoredColumns: table.headers.filter((header) => !known.has(header)),
      predictionsGenerated: false,
      notice: NOTICE,
      actorKind: 'INTERNAL_SERVICE',
      actorUserId: null,
    },
    201,
  );
}

export async function importReservations(
  body: BodyInit | null | undefined,
  now: Date,
): Promise<MockResponse> {
  if (!(body instanceof FormData)) {
    return mockError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Se requiere multipart/form-data');
  }
  const entries = [...body.entries()];
  if (entries.length > 1) return mockError(413, 'PAYLOAD_TOO_LARGE', 'Se admite un único archivo');
  const [name, file] = entries[0] ?? [];
  if (name !== 'file' || !(file instanceof File)) return fileError('IMPORT_FILE_REQUIRED');
  if (file.size > MOCK_IMPORT_MAX_BYTES)
    return mockError(413, 'PAYLOAD_TOO_LARGE', 'request file too large');
  const table = await readFile(file);
  if ('status' in table) return table;
  return checkHeaders(table) ?? processTable(table, file, now);
}
