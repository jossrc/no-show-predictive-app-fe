import 'server-only';

import type { z } from 'zod';

import { interpretFailure, interpretResponse } from '@/lib/api/response';
import type { ApiFailure, ApiResult } from '@/lib/api/result';
import { resolveTransport } from '@/lib/api/transport';
import { type ConfigProblem, getServerConfig } from '@/lib/config/server';
import {
  configurationFailure,
  invalidResponseFailure,
  networkFailure,
  timeoutFailure,
} from '@/lib/errors/api-errors';

export type QueryParams = Readonly<Record<string, string | undefined>>;

export interface FastifyRequest<T> {
  method?: 'GET' | 'POST';
  /** Ruta absoluta del backend, p. ej. `/api/v1/reservations`. */
  path: string;
  query?: QueryParams;
  body?: unknown;
  schema: z.ZodType<T>;
  timeoutMs: number;
  /** `internal` añade `x-api-key`; `public` (Health) no la envía. */
  access?: 'internal' | 'public';
  /** Estados no 2xx cuyo cuerpo forma parte del contrato (Health ML responde 503 con cuerpo). */
  acceptStatuses?: readonly number[];
}

const CONFIG_MESSAGES: Record<ConfigProblem, string> = {
  INVALID_DATA_MODE: 'FRONTEND_DATA_MODE debe ser "live" o "mock".',
  MISSING_API_KEY:
    'Falta FASTIFY_INTERNAL_API_KEY en el entorno del servidor (.env.local). La credencial nunca se envía al navegador.',
  INVALID_BASE_URL: 'FASTIFY_API_BASE_URL no es una URL http(s) válida.',
  LIVE_DISABLED_IN_PRODUCTION:
    'El modo LIVE está deshabilitado en producción hasta contar con autenticación y autorización aprobadas (HU-21/HU-22).',
  MOCK_DISABLED_IN_PRODUCTION: 'El modo mock solo se permite en entornos de prueba.',
};

export function buildRequestUrl(baseUrl: string, path: string, query: QueryParams = {}): URL {
  if (!path.startsWith('/api/')) throw new Error('Ruta de backend no permitida');
  const url = new URL(path, baseUrl);
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) url.searchParams.set(key, value);
  }
  return url;
}

function buildHeaders(accept: string, contentType: string | null, apiKey: string | null): Headers {
  const headers = new Headers({ Accept: accept });
  if (contentType) headers.set('Content-Type', contentType);
  if (apiKey) headers.set('x-api-key', apiKey);
  return headers;
}

function isTimeoutError(error: unknown): boolean {
  return error instanceof Error && error.name === 'TimeoutError';
}

function readFailure(error: unknown): ApiFailure {
  return isTimeoutError(error) ? timeoutFailure() : networkFailure();
}

interface TransportCall {
  method: 'GET' | 'POST';
  path: string;
  query?: QueryParams;
  /**
   * Cuerpo ya serializado. Con `FormData` no se fija `Content-Type`: `fetch` añade el boundary
   * multipart correcto.
   */
  body?: string | FormData;
  contentType?: string;
  accept: string;
  access?: 'internal' | 'public';
  signal: AbortSignal;
}

type TransportResult = { ok: true; response: Response } | ApiFailure;

/**
 * Transporte común servidor-servidor hacia Fastify: configuración, credencial, sin caché y sin
 * redirecciones. Nunca registra cabeceras ni la credencial. La interpretación del cuerpo depende
 * de la operación (JSON, multipart o descarga).
 */
async function sendToFastify(call: TransportCall): Promise<TransportResult> {
  const config = getServerConfig();
  if (!config.ok) return configurationFailure(CONFIG_MESSAGES[config.problem]);

  const apiKey = call.access === 'public' ? null : config.internalApiKey;
  const transport = await resolveTransport(config.mode);
  try {
    const response = await transport(buildRequestUrl(config.apiBaseUrl, call.path, call.query), {
      method: call.method,
      headers: buildHeaders(call.accept, call.contentType ?? null, apiKey),
      body: call.body,
      cache: 'no-store',
      redirect: 'error',
      signal: call.signal,
    });
    return { ok: true, response };
  } catch (error) {
    return readFailure(error);
  }
}

async function interpretJson<T>(
  sent: TransportResult,
  schema: z.ZodType<T>,
  acceptStatuses?: readonly number[],
): Promise<ApiResult<T>> {
  if (!sent.ok) return sent;
  try {
    return await interpretResponse(sent.response, schema, acceptStatuses);
  } catch (error) {
    // La lectura del cuerpo también puede agotar el presupuesto de tiempo.
    return readFailure(error);
  }
}

/**
 * Cliente HTTP servidor-servidor hacia Fastify. Nunca registra cabeceras ni la credencial,
 * no sigue redirecciones y no utiliza caché: reservas e historial cambian con cada ingesta.
 */
export async function fastifyRequest<T>(request: FastifyRequest<T>): Promise<ApiResult<T>> {
  const hasBody = request.body !== undefined;
  const sent = await sendToFastify({
    method: request.method ?? 'GET',
    path: request.path,
    query: request.query,
    body: hasBody ? JSON.stringify(request.body) : undefined,
    contentType: hasBody ? 'application/json' : undefined,
    accept: 'application/json',
    access: request.access,
    signal: AbortSignal.timeout(request.timeoutMs),
  });
  return interpretJson(sent, request.schema, request.acceptStatuses);
}

export interface FastifyMultipartRequest<T> {
  path: string;
  form: FormData;
  schema: z.ZodType<T>;
  timeoutMs: number;
}

/** POST `multipart/form-data` (p. ej. un archivo) con respuesta JSON validada por Zod. */
export async function fastifyMultipartRequest<T>(
  request: FastifyMultipartRequest<T>,
): Promise<ApiResult<T>> {
  const sent = await sendToFastify({
    method: 'POST',
    path: request.path,
    body: request.form,
    accept: 'application/json',
    signal: AbortSignal.timeout(request.timeoutMs),
  });
  return interpretJson(sent, request.schema);
}

export interface FastifyDownloadRequest {
  path: string;
  query?: QueryParams;
  /** Tipos de contenido admitidos para el cuerpo exitoso, p. ej. `['text/csv']`. */
  contentTypes: readonly string[];
  /** Presupuesto total, incluida la transferencia del cuerpo. */
  timeoutMs: number;
  /** Cancelación del consumidor (p. ej. la descarga se interrumpió en el navegador). */
  signal?: AbortSignal;
}

export interface FastifyDownload {
  ok: true;
  status: number;
  /** Respuesta sin leer: el cuerpo se reenvía como flujo, sin almacenarlo completo. */
  response: Response;
  requestId: string | null;
}

function acceptsContentType(response: Response, contentTypes: readonly string[]): boolean {
  const type = (response.headers.get('content-type') ?? '').toLowerCase();
  return contentTypes.some((expected) => type.startsWith(expected));
}

/**
 * GET de un archivo. El cuerpo exitoso no se interpreta como JSON; las respuestas no exitosas
 * conservan el tratamiento de errores JSON y un tipo de contenido inesperado es un error de
 * contrato (nunca se entrega como archivo).
 */
export async function fastifyDownload(
  request: FastifyDownloadRequest,
): Promise<FastifyDownload | ApiFailure> {
  const timeout = AbortSignal.timeout(request.timeoutMs);
  const sent = await sendToFastify({
    method: 'GET',
    path: request.path,
    query: request.query,
    accept: request.contentTypes.join(', '),
    signal: request.signal ? AbortSignal.any([timeout, request.signal]) : timeout,
  });
  if (!sent.ok) return sent;

  const { response } = sent;
  const requestId = response.headers.get('x-request-id');
  if (!response.ok) {
    try {
      return await interpretFailure(response);
    } catch (error) {
      return readFailure(error);
    }
  }
  if (!response.body || !acceptsContentType(response, request.contentTypes)) {
    // Se descarta el cuerpo sin esperar: la cancelación no debe demorar la respuesta de error.
    response.body?.cancel().catch(() => undefined);
    return invalidResponseFailure(response.status, requestId);
  }
  return { ok: true, status: response.status, response, requestId };
}
