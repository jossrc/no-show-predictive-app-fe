// @vitest-environment node
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/(workspace)/customer-retention/export/route';
import { RETENTION_IDS } from '@/tests/mocks/fastify/fixtures/retention';
import { resetRetentionStore } from '@/tests/mocks/fastify/retention-store';

const BASE = 'http://fastify.test';
const API_KEY = 'clave-interna-de-prueba-super-secreta-0123456789';
const APP = 'http://127.0.0.1:3001';
const EXPORT = `${BASE}/api/v1/retention/priority-clients/export`;
const CSV = '\uFEFF"ID cliente","ID reserva"\r\n"900000000004001","900000000003101"\r\n';
const DISPOSITION =
  'attachment; filename="clientes-prioritarios-retencion_xgboost_full_v1_20261011-1000.csv"';
const server = setupServer();
let upstream: URL | null = null;

/** `Response.text()` descarta el BOM al decodificar: se leen los bytes tal como se reenvían. */
async function rawText(response: Response): Promise<string> {
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(await response.arrayBuffer());
}

function exportRequest(search: string, headers: Record<string, string> = {}) {
  return new NextRequest(`${APP}/customer-retention/export?${search}`, {
    headers: { host: '127.0.0.1:3001', 'sec-fetch-site': 'same-origin', ...headers },
  });
}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  upstream = null;
  vi.unstubAllEnvs();
});
afterAll(() => server.close());
beforeEach(() => {
  vi.stubEnv('FRONTEND_DATA_MODE', 'live');
  vi.stubEnv('FASTIFY_API_BASE_URL', BASE);
  vi.stubEnv('FASTIFY_INTERNAL_API_KEY', API_KEY);
});

describe('Exportar CSV · Route Handler', () => {
  it('envía exactamente los filtros y el orden del listado y reenvía el CSV con sus cabeceras', async () => {
    server.use(
      http.get(EXPORT, ({ request }) => {
        upstream = new URL(request.url);
        expect(request.headers.get('x-api-key')).toBe(API_KEY);
        return new HttpResponse(new TextEncoder().encode(CSV), {
          headers: {
            'content-type': 'text/csv; charset=utf-8',
            'content-disposition': DISPOSITION,
            'x-request-id': 'req-export',
          },
        });
      }),
    );
    const response = await GET(
      exportRequest(
        'modelKey=xgboost_full_v1&clinicId=7&retentionStatus=PENDING&sort=probabilityNoShow&direction=desc',
      ),
    );
    expect(Object.fromEntries(upstream?.searchParams ?? [])).toEqual({
      modelKey: 'xgboost_full_v1',
      clinicId: '7',
      retentionStatus: 'PENDING',
      sort: 'probabilityNoShow',
      direction: 'desc',
    });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(response.headers.get('content-disposition')).toBe(DISPOSITION);
    expect(response.headers.get('x-request-id')).toBe('req-export');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await rawText(response)).toBe(CSV);
    expect(JSON.stringify([...response.headers])).not.toContain(API_KEY);
  });

  it.each([
    ['modelKey=random_forest_full_v1&limit=25', {}, 400],
    ['modelKey=random_forest_full_v1&cursor=abc', {}, 400],
    ['modelKey=random_forest_full_v1', { 'sec-fetch-site': 'cross-site' }, 403],
    ['modelKey=random_forest_full_v1', { host: 'evil.example' }, 403],
    ['modelKey=random_forest_full_v1', { origin: 'http://evil.example' }, 403],
  ])('rechaza «%s» %o sin contactar al backend', async (search, headers, status) => {
    const response = await GET(exportRequest(search, headers));
    expect(response.status).toBe(status);
    expect((await response.json()).ok).toBe(false);
    expect(upstream).toBeNull();
  });

  it('un error JSON del backend se responde como error, nunca como archivo', async () => {
    server.use(
      http.get(EXPORT, () =>
        HttpResponse.json(
          { error: { code: 'UNKNOWN_CLINIC', message: 'La sede no existe' }, requestId: 'req-422' },
          { status: 422 },
        ),
      ),
    );
    const failed = await GET(exportRequest('modelKey=random_forest_full_v1&clinicId=999'));
    expect(failed.status).toBe(422);
    expect(failed.headers.get('content-type')).toContain('application/json');
    expect(failed.headers.get('content-disposition')).toBeNull();
    expect(await failed.json()).toMatchObject({
      ok: false,
      error: { code: 'UNKNOWN_CLINIC', requestId: 'req-422' },
    });

    server.use(http.get(EXPORT, () => HttpResponse.json({ data: [] })));
    const unexpected = await GET(exportRequest('modelKey=random_forest_full_v1'));
    expect(unexpected.status).toBe(502);
    expect((await unexpected.json()).error.code).toBe('INVALID_RESPONSE');
  });

  it('en modo mock exporta todas las filas filtradas con el formato CSV del backend', async () => {
    vi.stubEnv('FRONTEND_DATA_MODE', 'mock');
    resetRetentionStore();
    const response = await GET(
      exportRequest('modelKey=random_forest_full_v1&sort=appointmentAt&direction=asc'),
    );
    expect(response.headers.get('content-disposition')).toMatch(
      /^attachment; filename="clientes-prioritarios-retencion_random_forest_full_v1_\d{8}-\d{4}\.csv"$/,
    );
    const text = await rawText(response);
    const lines = text.split('\r\n').filter(Boolean);
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(lines[0]).toContain('"ID cliente","ID reserva","Fecha y hora de cita (America/Lima)"');
    expect(lines).toHaveLength(6); // cabecera + 5 reservas en banda Alta, sin paginar
    expect(text).toContain(`"${RETENTION_IDS.contacted}"`);
    expect(text).toContain('"Campaña de retención enviada"');
    expect(text).not.toContain(RETENTION_IDS.outsideWindow);
  });
});
