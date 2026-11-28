import {
  appointmentAt,
  scoreRunId,
  scoreScoredAt,
} from '@/tests/mocks/fastify/fixtures/reservations';
import { toLimaParts } from '@/tests/mocks/fastify/lima-parts';
import type { MockResponse } from '@/tests/mocks/fastify/responses';
import {
  isMockResponse,
  latestScore,
  MOCK_RETENTION_CLINICS,
  parseRetentionFilters,
  priorityRows,
} from '@/tests/mocks/fastify/retention-rules';
import { retentionStore } from '@/tests/mocks/fastify/retention-store';

/**
 * Exportación CSV SIMULADA con el formato del backend: UTF-8 con BOM, CRLF, todas las celdas entre
 * comillas, valores con prefijo de fórmula neutralizados e identificadores como texto. Los
 * parámetros de paginación (`limit`, `cursor`) se rechazan como en Fastify.
 */
const HEADERS = [
  'ID cliente',
  'ID reserva',
  'Fecha y hora de cita (America/Lima)',
  'Fecha y hora de cita (UTC)',
  'ID sede',
  'Modelo predictivo',
  'Versión del modelo',
  'Probabilidad estimada de inasistencia',
  'Porcentaje estimado de inasistencia',
  'Banda relativa de riesgo (experimental)',
  'Estado de gestión de retención',
  'Fecha y hora de contacto (America/Lima)',
  'ID de ejecución de predicción',
  'Fecha de estimación (UTC)',
  'Política experimental',
  'Origen de la reserva',
];

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function cell(value: string | number | null): string {
  const text = value === null ? '' : String(value);
  const safe = FORMULA_PREFIX.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function line(cells: Array<string | number | null>, delimiter: string): string {
  return `${cells.map(cell).join(delimiter)}\r\n`;
}

function limaStamp(instant: string, separator: string): string {
  const p = toLimaParts(new Date(instant));
  return `${p.year}-${p.month}-${p.day}${separator}${p.hour}:${p.minute}`;
}

export function exportPriorityClients(params: URLSearchParams, now: Date): MockResponse {
  const filters = parseRetentionFilters(params, ['delimiter']);
  if (isMockResponse(filters)) return filters;
  const delimiter = params.get('delimiter') === 'semicolon' ? ';' : ',';
  const store = retentionStore(now);
  const unavailable = [MOCK_RETENTION_CLINICS.noPolicy, MOCK_RETENTION_CLINICS.storeDown];
  const rows = unavailable.includes(filters.clinicId as never)
    ? []
    : priorityRows(filters, store, now);
  const body = rows.map((reservation) => {
    const score = latestScore(reservation, filters.modelKey);
    const contact = store.contacts.get(reservation.id);
    const at = appointmentAt(reservation, now);
    return line(
      [
        reservation.clientId,
        reservation.id,
        limaStamp(at, ' '),
        at,
        reservation.clinicId,
        filters.modelKey,
        score ? `${score.model.key}:${score.model.hash}` : null,
        score?.probability ?? null,
        score ? (score.probability * 100).toFixed(2) : null,
        'Alto (exploratorio)',
        contact ? 'Campaña de retención enviada' : 'Gestión pendiente',
        contact ? limaStamp(contact.contactedAt, ' ') : null,
        score ? scoreRunId(reservation.id, score) : null,
        score ? scoreScoredAt(score, now) : null,
        `synthetic-${filters.modelKey} synthetic-research-v2`,
        reservation.origin === 'IMPORT' ? 'Importación de archivo' : 'Sistema de agendamiento',
      ],
      delimiter,
    );
  });
  const p = toLimaParts(now);
  const filename = `clientes-prioritarios-retencion_${filters.modelKey}_${p.year}${p.month}${p.day}-${p.hour}${p.minute}.csv`;
  return {
    status: 200,
    text: `﻿${line(HEADERS, delimiter)}${body.join('')}`,
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  };
}
