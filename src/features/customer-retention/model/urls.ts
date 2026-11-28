import {
  DEFAULT_RETENTION_FILTERS,
  type RetentionFilters,
  type RetentionQuery,
  TRAIL_SEPARATOR,
} from '@/features/customer-retention/model/query';
import { RETENTION_EXPORT_PATH, RETENTION_PATH } from '@/lib/routes';

/**
 * URLs de «Retención de clientes» y parámetros enviados a Fastify. Todo se construye campo a campo
 * desde listas blancas: ningún parámetro del navegador se reenvía sin validar.
 */

interface Page {
  cursor: string | null;
  trail: string[];
}

const FIRST_PAGE: Page = { cursor: null, trail: [] };

/** Filtros y orden comunes al listado y a la exportación (sin paginación). */
function filterParams(filters: RetentionFilters): Record<string, string> {
  const params: Record<string, string> = {
    modelKey: filters.modelKey,
    sort: filters.sort,
    direction: filters.direction,
  };
  if (filters.clinicId) params.clinicId = filters.clinicId;
  if (filters.retentionStatus) params.retentionStatus = filters.retentionStatus;
  return params;
}

/** `GET /retention/priority-clients`: filtros + `limit` + `cursor` opaco. */
export function toPriorityClientParams(query: RetentionQuery): Record<string, string> {
  const params = { ...filterParams(query), limit: String(query.limit) };
  return query.cursor ? { ...params, cursor: query.cursor } : params;
}

/**
 * `GET /retention/priority-clients/export`: exactamente los filtros y el orden del listado, sin
 * `limit`, `cursor` ni `prev` (la exportación incluye todas las filas que cumplen los filtros).
 */
export function toExportParams(filters: RetentionFilters): Record<string, string> {
  return filterParams(filters);
}

/**
 * URL canónica de la pantalla. `modelKey` se escribe siempre (el regreso desde el detalle exige
 * una consulta explícita); el resto se omite cuando coincide con el valor predeterminado.
 */
export function buildRetentionHref(filters: RetentionFilters, page: Page = FIRST_PAGE): string {
  const defaults = DEFAULT_RETENTION_FILTERS;
  const params = new URLSearchParams({ modelKey: filters.modelKey });
  if (filters.clinicId) params.set('clinicId', filters.clinicId);
  if (filters.retentionStatus) params.set('retentionStatus', filters.retentionStatus);
  if (filters.sort !== defaults.sort) params.set('sort', filters.sort);
  if (filters.direction !== defaults.direction) params.set('direction', filters.direction);
  if (filters.limit !== defaults.limit) params.set('limit', String(filters.limit));
  if (page.cursor) {
    params.set('cursor', page.cursor);
    if (page.trail.length > 0) params.set('prev', page.trail.join(TRAIL_SEPARATOR));
  }
  return `${RETENTION_PATH}?${params.toString()}`;
}

/** Estado completo actual (enlace al detalle y regreso exacto). */
export function currentRetentionHref(query: RetentionQuery): string {
  return buildRetentionHref(query, query);
}

/** Enlace de descarga del Route Handler propio (nunca la URL del backend). */
export function buildExportHref(filters: RetentionFilters): string {
  return `${RETENTION_EXPORT_PATH}?${new URLSearchParams(toExportParams(filters)).toString()}`;
}

export function retentionPageHrefs(query: RetentionQuery, nextCursor: string | null) {
  const previous = query.cursor
    ? { cursor: query.trail.at(-1) ?? null, trail: query.trail.slice(0, -1) }
    : null;
  const next = nextCursor
    ? { cursor: nextCursor, trail: query.cursor ? [...query.trail, query.cursor] : [] }
    : null;
  return {
    first: buildRetentionHref(query),
    previous: previous ? buildRetentionHref(query, previous) : null,
    next: next ? buildRetentionHref(query, next) : null,
  };
}

export function retentionPageNumber(query: RetentionQuery): number {
  return query.cursor ? query.trail.length + 2 : 1;
}
