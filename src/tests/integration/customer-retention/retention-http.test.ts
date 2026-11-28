// @vitest-environment node
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  listPriorityClients,
  recordRetentionContact,
} from '@/features/customer-retention/api/retention.server';
import { parseRetentionParams } from '@/features/customer-retention/model/query';
import { RETENTION_IDS, RETENTION_RESERVATIONS } from '@/tests/mocks/fastify/fixtures/retention';
import { buildRetentionContact } from '@/tests/mocks/fastify/retention-store';
import { NOW } from '@/tests/support/fixtures';
import { priorityListFixture } from '@/tests/support/retention-fixtures';

const BASE = 'http://fastify.test';
const API_KEY = 'clave-interna-de-prueba-super-secreta-0123456789';
const RUN = '00000000-0000-4000-8000-000000003101';
const server = setupServer();

let captured: { method: string; url: URL; apiKey: string | null; body: unknown } | null = null;

function capture(status: number, body: unknown) {
  return async ({ request }: { request: Request }) => {
    captured = {
      method: request.method,
      url: new URL(request.url),
      apiKey: request.headers.get('x-api-key'),
      body: request.method === 'POST' ? await request.json() : null,
    };
    return HttpResponse.json(body as Record<string, unknown>, { status });
  };
}

function contact(replayed: boolean) {
  const reservation = RETENTION_RESERVATIONS.find((item) => item.id === RETENTION_IDS.pendingRf)!;
  const score = reservation.scores[0]!;
  const record = buildRetentionContact(
    reservation,
    score,
    { contactId: '9', contactedAt: '2026-10-11T14:00:00.000Z' },
    NOW,
  );
  return { data: { ...record, replayed }, requestId: 'req-contact' };
}

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => {
  server.resetHandlers();
  captured = null;
  vi.unstubAllEnvs();
});
afterAll(() => server.close());
beforeEach(() => {
  vi.stubEnv('FRONTEND_DATA_MODE', 'live');
  vi.stubEnv('FASTIFY_API_BASE_URL', BASE);
  vi.stubEnv('FASTIFY_INTERNAL_API_KEY', API_KEY);
});

describe('Retención · integración servidor-servidor', () => {
  it('lista con parámetros de lista blanca, credencial de servidor y contrato validado', async () => {
    server.use(
      http.get(`${BASE}/api/v1/retention/priority-clients`, capture(200, priorityListFixture())),
    );
    const { query } = parseRetentionParams({
      modelKey: 'xgboost_full_v1',
      cursor: 'c2',
      prev: 'c1',
      otro: '1',
    });
    const result = await listPriorityClients(query);
    expect(result.ok && result.data.data.length).toBe(5);
    expect(captured?.apiKey).toBe(API_KEY);
    expect(Object.fromEntries(captured?.url.searchParams ?? [])).toEqual({
      modelKey: 'xgboost_full_v1',
      sort: 'appointmentAt',
      direction: 'asc',
      limit: '25',
      cursor: 'c2',
    });
  });

  it('una respuesta incompatible con el contrato nunca se convierte en una lista vacía', async () => {
    const list = priorityListFixture();
    const broken = { ...list, data: [{ ...list.data[0], clientId: 900000000004001 }] };
    server.use(http.get(`${BASE}/api/v1/retention/priority-clients`, capture(200, broken)));
    const result = await listPriorityClients(parseRetentionParams({}).query);
    expect(!result.ok && result.error.code).toBe('INVALID_RESPONSE');
  });

  it.each([
    [201, false],
    [200, true],
  ])('POST …/retention-contacts %i envía solo cliente, modelo y run', async (status, replayed) => {
    server.use(
      http.post(
        `${BASE}/api/v1/reservations/${RETENTION_IDS.pendingRf}/retention-contacts`,
        capture(status, contact(replayed)),
      ),
    );
    const body = {
      clientId: '900000000004001',
      modelKey: 'random_forest_full_v1' as const,
      predictionRunId: RUN,
    };
    const result = await recordRetentionContact(RETENTION_IDS.pendingRf, body);
    expect(captured?.method).toBe('POST');
    expect(captured?.body).toEqual(body);
    expect(captured?.apiKey).toBe(API_KEY);
    expect(
      result.ok && [result.status, result.data.replayed, result.data.communicationSent],
    ).toEqual([status, replayed, false]);
  });

  it('conserva motivos y el registro existente de los conflictos 409 (lista blanca de detalles)', async () => {
    const path = `${BASE}/api/v1/reservations/${RETENTION_IDS.pendingRf}/retention-contacts`;
    const body = {
      clientId: '900000000004001',
      modelKey: 'random_forest_full_v1' as const,
      predictionRunId: RUN,
    };
    const existing = {
      contactId: '7',
      contactedAt: '2026-10-10T20:15:00.000Z',
      modelKey: 'xgboost_full_v1',
      predictionRunId: '00000000-0000-4000-8000-000000000001',
    };
    server.use(
      http.post(path, () =>
        HttpResponse.json(
          {
            error: {
              code: 'RETENTION_CONTACT_ALREADY_RECORDED',
              message: 'Ya registrada',
              details: { ...existing, internal: 'x' },
            },
            requestId: 'req-409',
          },
          { status: 409 },
        ),
      ),
    );
    const conflict = await recordRetentionContact(RETENTION_IDS.pendingRf, body);
    expect(!conflict.ok && conflict.error).toMatchObject({
      code: 'RETENTION_CONTACT_ALREADY_RECORDED',
      requestId: 'req-409',
      details: { existingContact: existing },
    });
    expect(!conflict.ok && JSON.stringify(conflict.error)).not.toContain('internal');

    const reasons = [
      { code: 'PREDICTION_NOT_LATEST', message: 'La predicción indicada no es la última' },
    ];
    server.use(
      http.post(path, () =>
        HttpResponse.json(
          {
            error: { code: 'RETENTION_NOT_ELIGIBLE', message: 'No elegible', details: { reasons } },
            requestId: 'r',
          },
          { status: 409 },
        ),
      ),
    );
    const ineligible = await recordRetentionContact(RETENTION_IDS.pendingRf, body);
    expect(!ineligible.ok && ineligible.error.reasons).toEqual(reasons);
  });
});
