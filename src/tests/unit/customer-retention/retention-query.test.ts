import { describe, expect, it } from 'vitest';

import {
  DEFAULT_RETENTION_FILTERS,
  parseExportParams,
  parseRetentionParams,
} from '@/features/customer-retention/model/query';
import {
  buildExportHref,
  buildRetentionHref,
  retentionPageHrefs,
  toExportParams,
  toPriorityClientParams,
} from '@/features/customer-retention/model/urls';
import {
  backLinkLabel,
  buildDetailHref,
  resolveBackHref,
} from '@/features/reservations/model/list-url';

describe('Retención · filtros, orden y paginación en la URL', () => {
  it('aplica los valores predeterminados y reemplaza los inválidos con aviso', () => {
    expect(parseRetentionParams({}).query).toEqual({
      ...DEFAULT_RETENTION_FILTERS,
      cursor: null,
      trail: [],
    });
    expect(DEFAULT_RETENTION_FILTERS).toMatchObject({
      modelKey: 'random_forest_full_v1',
      sort: 'appointmentAt',
      direction: 'asc',
      limit: 25,
    });
    const parsed = parseRetentionParams({
      modelKey: 'ensemble',
      retentionStatus: 'CONTACTED',
      sort: 'riskLevel',
      clinicId: '0',
      limit: '500',
      cursor: 'no válido',
    });
    expect(parsed.query).toEqual({ ...DEFAULT_RETENTION_FILTERS, cursor: null, trail: [] });
    expect(parsed.notices).toHaveLength(6);
  });

  it('serializa al backend solo parámetros admitidos y reinicia el cursor al cambiar filtros', () => {
    const { query } = parseRetentionParams({
      modelKey: 'xgboost_full_v1',
      clinicId: '7',
      retentionStatus: 'PENDING',
      sort: 'probabilityNoShow',
      direction: 'desc',
      limit: '10',
      cursor: 'c2',
      prev: 'c1',
      ignorado: 'x',
    });
    expect(toPriorityClientParams(query)).toEqual({
      modelKey: 'xgboost_full_v1',
      clinicId: '7',
      retentionStatus: 'PENDING',
      sort: 'probabilityNoShow',
      direction: 'desc',
      limit: '10',
      cursor: 'c2',
    });
    const pages = retentionPageHrefs(query, 'c3');
    expect(pages.next).toContain('cursor=c3');
    expect(pages.next).toContain('prev=c1.c2');
    expect(pages.previous).toContain('cursor=c1');
    // Un cambio de modelo produce una URL nueva sin cursor (ligado al contexto anterior).
    const changed = buildRetentionHref({ ...query, modelKey: 'random_forest_full_v1' });
    expect(changed).not.toMatch(/cursor|prev/);
    expect(changed).toContain('modelKey=random_forest_full_v1');
  });

  it('la exportación usa los mismos filtros y orden, sin limit, cursor ni prev', () => {
    const { query } = parseRetentionParams({
      modelKey: 'xgboost_full_v1',
      clinicId: '11',
      retentionStatus: 'CAMPAIGN_SENT',
      sort: 'probabilityNoShow',
      direction: 'desc',
      limit: '10',
      cursor: 'c2',
      prev: 'c1',
    });
    const expected = {
      modelKey: 'xgboost_full_v1',
      clinicId: '11',
      retentionStatus: 'CAMPAIGN_SENT',
      sort: 'probabilityNoShow',
      direction: 'desc',
    };
    expect(toExportParams(query)).toEqual(expected);
    const href = new URL(buildExportHref(query), 'http://127.0.0.1');
    expect(href.pathname).toBe('/customer-retention/export');
    expect(Object.fromEntries(href.searchParams)).toEqual(expected);
    expect(parseExportParams(href.searchParams)).toMatchObject(expected);
  });

  it.each([
    'modelKey=random_forest_full_v1&limit=10',
    'modelKey=random_forest_full_v1&cursor=abc',
    'modelKey=random_forest_full_v1&prev=abc',
    'modelKey=random_forest_full_v1&modelKey=xgboost_full_v1',
    'modelKey=otro',
    'clinicId=abc',
    'url=http://example.com',
  ])('el Route Handler de exportación rechaza «%s»', (search) => {
    expect(parseExportParams(new URLSearchParams(search))).toBeNull();
  });

  it('el detalle regresa a la retención con sus filtros y bloquea redirecciones abiertas', () => {
    const back = buildRetentionHref(
      { ...DEFAULT_RETENTION_FILTERS, clinicId: '7', retentionStatus: 'PENDING' },
      { cursor: 'c2', trail: ['c1'] },
    );
    const detail = new URL(buildDetailHref('900000000003101', back), 'http://127.0.0.1');
    const resolved = resolveBackHref(detail.searchParams.get('back') ?? undefined);
    expect(resolved).toBe(back);
    expect(backLinkLabel(resolved)).toBe('Volver a retención de clientes');
    for (const hostile of [
      'https://evil.example/customer-retention?x=1',
      '//evil.example',
      '/customer-retention-x?x',
    ]) {
      expect(resolveBackHref(hostile)).toBe('/reservations');
    }
  });
});
