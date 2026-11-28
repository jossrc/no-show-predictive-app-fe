// @vitest-environment node
import { readFileSync } from 'node:fs';

import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/(workspace)/reservation-import/upload/route';
import { getReservationRisk } from '@/features/reservation-risk/api/risk.server';
import { getReservation, listReservations } from '@/features/reservations/api/reservations.server';
import { parseReservationListParams } from '@/features/reservations/model/list-query';
import { resetImportedReservations } from '@/tests/mocks/fastify/mock-reservations';
import { importResultFixture } from '@/tests/support/retention-fixtures';

const BASE = 'http://fastify.test';
const API_KEY = 'clave-interna-de-prueba-super-secreta-0123456789';
const APP = 'http://127.0.0.1:3001';
const IMPORTS = `${BASE}/api/v1/reservation-imports`;
const TEMPLATE = new Uint8Array(
  readFileSync('public/templates/reservation_import_v1_template.csv'),
);
const server = setupServer();
let upstream: { contentType: string; apiKey: string | null; fields: string[]; file: File } | null =
  null;

function csv(text: string | Uint8Array<ArrayBuffer>, name = 'reservas.csv') {
  return new File([text], name, { type: 'text/csv' });
}

/** Solicitud multipart real (con boundary y Content-Length) como la envía el navegador. */
async function upload(files: File[], headers: Record<string, string> = {}) {
  const form = new FormData();
  for (const file of files) form.append('file', file, file.name);
  const encoded = new Request(APP, { method: 'POST', body: form });
  const body = await encoded.arrayBuffer();
  const request = new NextRequest(`${APP}/reservation-import/upload`, {
    method: 'POST',
    body,
    headers: {
      host: '127.0.0.1:3001',
      origin: APP,
      'content-type': encoded.headers.get('content-type') ?? '',
      'content-length': String(body.byteLength),
      ...headers,
    },
  });
  const response = await POST(request);
  return { status: response.status, body: await response.json() };
}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  upstream = null;
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
afterAll(() => server.close());
beforeEach(() => {
  vi.stubEnv('FRONTEND_DATA_MODE', 'live');
  vi.stubEnv('FASTIFY_API_BASE_URL', BASE);
  vi.stubEnv('FASTIFY_INTERNAL_API_KEY', API_KEY);
});

describe('Importación · Route Handler multipart', () => {
  it('reenvía un único archivo en el campo «file» con boundary y credencial de servidor', async () => {
    server.use(
      http.post(IMPORTS, async ({ request }) => {
        const form = await request.formData();
        upstream = {
          contentType: request.headers.get('content-type') ?? '',
          apiKey: request.headers.get('x-api-key'),
          fields: [...form.keys()],
          file: form.get('file') as File,
        };
        const data = importResultFixture('COMPLETED_WITH_REJECTIONS');
        return HttpResponse.json({ data, requestId: 'req-import' }, { status: 201 });
      }),
    );
    const { status, body } = await upload([csv(TEMPLATE)]);
    expect(upstream?.contentType).toMatch(/^multipart\/form-data; boundary=/);
    expect(upstream?.apiKey).toBe(API_KEY);
    expect(upstream?.fields).toEqual(['file']);
    expect(upstream?.file.name).toBe('reservas.csv');
    expect(Buffer.from(await upstream!.file.arrayBuffer()).equals(Buffer.from(TEMPLATE))).toBe(
      true,
    );
    expect(status).toBe(200);
    expect(body).toMatchObject({ ok: true, status: 201, requestId: 'req-import' });
    expect(body.data.status).toBe('COMPLETED_WITH_REJECTIONS');
    expect(JSON.stringify(body)).not.toContain(API_KEY);
  });

  it.each([
    ['origen ajeno', [csv('x')], { origin: 'http://evil.example' }, 403, 'FORBIDDEN_REQUEST'],
    ['host externo', [csv('x')], { host: 'evil.example' }, 403, 'FORBIDDEN_REQUEST'],
    [
      'tamaño declarado excesivo',
      [csv('x')],
      { 'content-length': String(6 * 1024 * 1024) },
      413,
      'PAYLOAD_TOO_LARGE',
    ],
    ['dos archivos', [csv('a'), csv('b', 'otro.csv')], {}, 400, 'IMPORT_FILE_REQUIRED'],
    ['formato .xls', [csv('x', 'reservas.xls')], {}, 415, 'UNSUPPORTED_FILE_FORMAT'],
    ['archivo vacío', [csv('')], {}, 400, 'EMPTY_FILE'],
  ])('rechaza %s sin contactar al backend', async (_, files, headers, status, code) => {
    const response = await upload(files, headers);
    expect(response).toMatchObject({ status, body: { ok: false, error: { code } } });
    expect(upstream).toBeNull();
  });

  it('respeta el límite configurado y la configuración segura del servidor', async () => {
    vi.stubEnv('RESERVATION_IMPORT_MAX_FILE_BYTES', '10');
    expect((await upload([csv('12345678901')])).body.error.code).toBe('PAYLOAD_TOO_LARGE');
    vi.stubEnv('RESERVATION_IMPORT_MAX_FILE_BYTES', '');
    vi.stubEnv('FASTIFY_INTERNAL_API_KEY', '');
    const missingKey = await upload([csv(TEMPLATE)]);
    expect(missingKey).toMatchObject({ status: 500, body: { error: { kind: 'configuration' } } });
    vi.stubEnv('FASTIFY_INTERNAL_API_KEY', API_KEY);
    vi.stubEnv('NODE_ENV', 'production');
    expect((await upload([csv(TEMPLATE)])).body.error.kind).toBe('configuration');
    expect(upstream).toBeNull();
  });

  it('conserva errores generales del archivo con sus detalles y distingue la falta de respuesta', async () => {
    const columns = ['DiaryGCreated', 'DiaryZoneIDs'];
    server.use(
      http.post(IMPORTS, () =>
        HttpResponse.json(
          {
            error: {
              code: 'MISSING_REQUIRED_COLUMNS',
              message: 'Faltan columnas obligatorias del contrato de importación',
              errors: [
                { field: 'file', code: 'MISSING_REQUIRED_COLUMNS', message: 'x', source: 'body' },
              ],
              details: { columns },
            },
            requestId: 'req-422',
          },
          { status: 422 },
        ),
      ),
    );
    const invalid = await upload([csv(TEMPLATE)]);
    expect(invalid.status).toBe(422);
    expect(invalid.body.error).toMatchObject({
      code: 'MISSING_REQUIRED_COLUMNS',
      details: { columns },
    });

    server.use(http.post(IMPORTS, () => HttpResponse.error()));
    const lost = await upload([csv(TEMPLATE)]);
    expect(lost).toMatchObject({ status: 502, body: { error: { code: 'NETWORK_ERROR' } } });
  });
});

describe('Importación · modo mock e integración con reservas', () => {
  beforeEach(() => {
    vi.stubEnv('FRONTEND_DATA_MODE', 'mock');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-25T15:00:00.000Z'));
    resetImportedReservations();
  });

  it('procesa la plantilla, evita duplicados y unifica las reservas importadas con su procedencia', async () => {
    const first = await upload([csv(TEMPLATE)]);
    expect(first.body.data).toMatchObject({ status: 'COMPLETED', totalRows: 3, acceptedRows: 3 });
    const again = await upload([csv(TEMPLATE)]);
    expect(again.body.data).toMatchObject({ status: 'NO_ROWS_ACCEPTED', rejectedRows: 3 });
    expect(again.body.data.rejectionSummary).toEqual([
      { code: 'ALREADY_IMPORTED', message: expect.any(String), rows: 3 },
    ]);

    const { query } = parseReservationListParams(
      { from: '2026-12-01', to: '2026-12-02' },
      '2026-11-25',
    );
    const list = await listReservations(query);
    const imported = list.ok
      ? list.data.data.find((item) => item.reservationId === '900000000951001')
      : null;
    expect(imported).toMatchObject({ origin: 'IMPORT', importBatchId: first.body.data.batchId });
    const detail = await getReservation('900000000951002');
    expect(detail.ok && [detail.data.origin, detail.data.hasRescheduleEvent]).toEqual([
      'IMPORT',
      true,
    ]);
    const risk = await getReservationRisk('900000000951002');
    expect(risk.ok && risk.data.reasons.map((reason) => reason.code)).toEqual([
      'RESCHEDULED_WITHOUT_ORIGINAL_SNAPSHOT',
      'SCHEDULED_SERVICES_NOT_POINT_IN_TIME',
      'HISTORY_COVERAGE_INCOMPLETE',
    ]);
  });

  it('informa columnas faltantes y rechazos con varios motivos por fila', async () => {
    const missing = await upload([csv('DiaryGID,DiaryGClientID\n1,2\n')]);
    expect(missing.body.error.details.columns).toContain('DiaryGClinicID');
    const header = new TextDecoder().decode(TEMPLATE).split('\n')[0];
    const result = await upload([
      csv(
        `${header},Observaciones\nabc,900000000952001,99,2026-12-01,10:00,,2026-11-20 09:15,5,0,900101,0,0,0,,x\n`,
      ),
    ]);
    expect(result.body.data.status).toBe('NO_ROWS_ACCEPTED');
    expect(result.body.data.ignoredColumns).toEqual(['Observaciones']);
    const codes = result.body.data.rejectedRowDetails[0].errors.map(
      (error: { code: string }) => error.code,
    );
    expect(codes).toEqual(['INVALID_IDENTIFIER', 'UNKNOWN_CLINIC', 'INVALID_FLAG']);
  });
});
