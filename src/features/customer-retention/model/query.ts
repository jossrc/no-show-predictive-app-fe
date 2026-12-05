import {
  PRIORITY_SORT_FIELDS,
  type PrioritySortField,
  RETENTION_STATUSES,
  type RetentionStatus,
} from '@/features/customer-retention/api/retention.contract';
import {
  DEFAULT_MODEL_KEY,
  MODEL_KEYS,
  type ModelKey,
} from '@/features/prediction-models/api/contract';
import {
  DEFAULT_LIMIT,
  isValidClinicId,
  type RawSearchParams,
  SORT_DIRECTIONS,
  type SortDirection,
} from '@/features/reservations/model/list-query';

/**
 * Estado de «Retención de clientes» en la URL: filtros, modelo, orden y página. Es la única fuente
 * de verdad. No existen filtros de fechas: la ventana de 72 horas la define el backend.
 */
export const TRAIL_SEPARATOR = '.';
const CURSOR_PATTERN = /^[A-Za-z0-9_-]{1,512}$/;
const MAX_TRAIL = 100;

export interface RetentionFilters {
  /** Modelo cuya última estimación se evalúa: nunca se combinan RF y XGBoost. */
  modelKey: ModelKey;
  clinicId: string | null;
  retentionStatus: RetentionStatus | null;
  sort: PrioritySortField;
  direction: SortDirection;
  limit: number;
}

/** `cursor` es opaco y está ligado a los filtros; `trail` guarda los cursores anteriores. */
export interface RetentionQuery extends RetentionFilters {
  cursor: string | null;
  trail: string[];
}

export interface ParsedRetentionParams {
  query: RetentionQuery;
  notices: string[];
}

export const DEFAULT_RETENTION_FILTERS: RetentionFilters = {
  modelKey: DEFAULT_MODEL_KEY,
  clinicId: null,
  retentionStatus: null,
  sort: 'appointmentAt',
  direction: 'asc',
  limit: DEFAULT_LIMIT,
};

function first(raw: RawSearchParams, key: string): string | undefined {
  const value = raw[key];
  return Array.isArray(value) ? value[0] : value;
}

function pick<T extends string>(value: string | undefined, allowed: readonly T[]): T | null {
  return allowed.find((item) => item === value) ?? null;
}

function parseChoice<T extends string>(
  raw: RawSearchParams,
  key: string,
  allowed: readonly T[],
  notice: string,
  notices: string[],
): T | null {
  const value = first(raw, key);
  if (value === undefined || value === '') return null;
  const match = pick(value, allowed);
  if (!match) notices.push(notice);
  return match;
}

function parseClinicId(value: string | undefined, notices: string[]): string | null {
  if (value === undefined || value === '') return null;
  if (isValidClinicId(value)) return value;
  notices.push('El número de sede no era válido; se quitó ese filtro.');
  return null;
}

function parseLimit(value: string | undefined, notices: string[]): number {
  if (value === undefined) return DEFAULT_LIMIT;
  const limit = /^\d{1,3}$/.test(value) ? Number(value) : NaN;
  if (limit >= 1 && limit <= 100) return limit;
  notices.push(`El tamaño de página no era válido; se muestran ${DEFAULT_LIMIT} por página.`);
  return DEFAULT_LIMIT;
}

function parsePage(raw: RawSearchParams, notices: string[]) {
  const cursor = first(raw, 'cursor');
  if (cursor === undefined) return { cursor: null, trail: [] };
  const trail = (first(raw, 'prev') ?? '').split(TRAIL_SEPARATOR).filter(Boolean);
  const valid = CURSOR_PATTERN.test(cursor) && trail.every((item) => CURSOR_PATTERN.test(item));
  if (valid && trail.length <= MAX_TRAIL) return { cursor, trail };
  notices.push('La posición de paginación no era válida; se muestra la primera página.');
  return { cursor: null, trail: [] };
}

/**
 * Normaliza los search params. Los valores inválidos se reemplazan por los predeterminados y se
 * informan; un cursor solo se conserva si su formato es válido (el backend valida su contexto).
 */
export function parseRetentionParams(raw: RawSearchParams): ParsedRetentionParams {
  const notices: string[] = [];
  const modelKey =
    parseChoice(raw, 'modelKey', MODEL_KEYS, 'El modelo indicado no se reconoció.', notices) ??
    DEFAULT_MODEL_KEY;
  const retentionStatus = parseChoice(
    raw,
    'retentionStatus',
    RETENTION_STATUSES,
    'El estado de gestión indicado no era válido.',
    notices,
  );
  const sort =
    parseChoice(
      raw,
      'sort',
      PRIORITY_SORT_FIELDS,
      'El criterio de orden no era válido.',
      notices,
    ) ?? 'appointmentAt';
  const direction =
    parseChoice(
      raw,
      'direction',
      SORT_DIRECTIONS,
      'La dirección de orden no era válida.',
      notices,
    ) ?? 'asc';
  const query: RetentionQuery = {
    modelKey,
    clinicId: parseClinicId(first(raw, 'clinicId'), notices),
    retentionStatus,
    sort,
    direction,
    limit: parseLimit(first(raw, 'limit'), notices),
    ...parsePage(raw, notices),
  };
  return { query, notices };
}

const EXPORT_KEYS = new Set(['modelKey', 'clinicId', 'retentionStatus', 'sort', 'direction']);

/**
 * Parámetros del Route Handler de exportación: lista blanca estricta. Una clave desconocida,
 * repetida o de paginación, o un valor inválido, invalida la solicitud completa (null): nunca se
 * exporta con filtros distintos de los solicitados.
 */
export function parseExportParams(params: URLSearchParams): RetentionFilters | null {
  const keys = [...params.keys()];
  if (keys.some((key) => !EXPORT_KEYS.has(key)) || new Set(keys).size !== keys.length) return null;
  const { query, notices } = parseRetentionParams(Object.fromEntries(params));
  if (notices.length > 0) return null;
  return {
    modelKey: query.modelKey,
    clinicId: query.clinicId,
    retentionStatus: query.retentionStatus,
    sort: query.sort,
    direction: query.direction,
    limit: query.limit,
  };
}
