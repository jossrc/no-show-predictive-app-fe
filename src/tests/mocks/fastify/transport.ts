import { ML_HEALTH, MODEL_CATALOG } from '@/tests/mocks/fastify/fixtures/support';
import { listMockReservations } from '@/tests/mocks/fastify/list';
import {
  isOperationalListPath,
  listOperationalRecords,
} from '@/tests/mocks/fastify/operational-lists';
import {
  importReservations,
  RESERVATION_IMPORTS_PATH,
} from '@/tests/mocks/fastify/reservation-import-routes';
import { handleReservationRoute } from '@/tests/mocks/fastify/reservation-routes';
import { mockData, mockError, type MockResponse } from '@/tests/mocks/fastify/responses';
import { exportPriorityClients } from '@/tests/mocks/fastify/retention-export';
import {
  listPriorityClients,
  recordRetentionContact,
  RETENTION_EXPORT_PATH,
  RETENTION_LIST_PATH,
} from '@/tests/mocks/fastify/retention-routes';

/**
 * Backend Fastify SIMULADO para pruebas (`FRONTEND_DATA_MODE=mock`). Devuelve objetos
 * `Response` reales para ejercitar el mismo parseo y validación que el modo LIVE: JSON, CSV
 * (`text/csv` con sus cabeceras) y solicitudes `multipart/form-data` con `FormData`.
 * No realiza llamadas de red ni escribe en bases de datos.
 */
let requestCounter = 0;

interface MockRequest {
  method: string;
  url: URL;
  body: BodyInit | null | undefined;
  now: Date;
}

const RETENTION_CONTACT = /^\/api\/v1\/reservations\/(\d+)\/retention-contacts$/;

/** Rutas de colección (la primera coincidencia responde); el resto son rutas por reserva. */
const ROUTES: ReadonlyArray<{
  matches: (request: MockRequest) => boolean;
  handle: (request: MockRequest) => MockResponse | Promise<MockResponse>;
}> = [
  {
    matches: ({ method, url }) => method === 'GET' && url.pathname === '/api/v1/ml/models',
    handle: () => mockData(MODEL_CATALOG),
  },
  {
    matches: ({ method, url }) => method === 'GET' && url.pathname === '/api/v1/reservations',
    handle: ({ url, now }) => listMockReservations(url.searchParams, now),
  },
  {
    matches: ({ method, url }) => method === 'GET' && isOperationalListPath(url.pathname),
    handle: ({ url, now }) => {
      const { pathname } = url;
      return isOperationalListPath(pathname)
        ? listOperationalRecords(pathname, url.searchParams, now)
        : mockError(404, 'NOT_FOUND', 'Ruta no encontrada');
    },
  },
  {
    matches: ({ method, url }) => method === 'GET' && url.pathname === RETENTION_LIST_PATH,
    handle: ({ url, now }) => listPriorityClients(url.searchParams, now),
  },
  {
    matches: ({ method, url }) => method === 'GET' && url.pathname === RETENTION_EXPORT_PATH,
    handle: ({ url, now }) => exportPriorityClients(url.searchParams, now),
  },
  {
    matches: ({ method, url }) => method === 'POST' && url.pathname === RESERVATION_IMPORTS_PATH,
    handle: ({ body, now }) => importReservations(body, now),
  },
  {
    matches: ({ method, url }) => method === 'POST' && RETENTION_CONTACT.test(url.pathname),
    handle: ({ url, body, now }) =>
      recordRetentionContact(
        RETENTION_CONTACT.exec(url.pathname)?.[1] ?? '',
        typeof body === 'string' ? body : null,
        now,
      ),
  },
];

async function route(request: MockRequest, headers: Headers): Promise<MockResponse> {
  if (request.url.pathname === '/api/v1/health/ml') return { status: 200, body: ML_HEALTH };
  if (!headers.get('x-api-key')) return mockError(401, 'UNAUTHORIZED', 'Autenticación requerida');
  const match = ROUTES.find((candidate) => candidate.matches(request));
  if (match) return match.handle(request);
  const { method, url, body, now } = request;
  return handleReservationRoute(method, url, typeof body === 'string' ? body : null, now);
}

export async function mockFastifyTransport(url: URL, init: RequestInit): Promise<Response> {
  const requestId = `mock-req-${++requestCounter}`;
  const request = { method: init.method ?? 'GET', url, body: init.body, now: new Date() };
  const result = await route(request, new Headers(init.headers));
  if (result.text !== undefined) {
    return new Response(result.text, {
      status: result.status,
      headers: { ...result.headers, 'x-request-id': requestId },
    });
  }
  const isHealth = url.pathname === '/api/v1/health/ml';
  const payload = result.body ? { ...result.body, ...(isHealth ? {} : { requestId }) } : undefined;
  return new Response(payload ? JSON.stringify(payload) : null, {
    status: result.status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'x-request-id': requestId },
  });
}
