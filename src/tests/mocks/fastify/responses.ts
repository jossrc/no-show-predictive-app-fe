export interface MockResponse {
  status: number;
  /** Sin `requestId`: el transporte lo añade como haría Fastify. */
  body?: Record<string, unknown>;
  /** Cuerpo no JSON (p. ej. CSV) con sus cabeceras; excluyente con `body`. */
  text?: string;
  headers?: Record<string, string>;
}

export function mockOk(body: Record<string, unknown>, status = 200): MockResponse {
  return { status, body };
}

export function mockData(data: unknown, status = 200): MockResponse {
  return { status, body: { data } };
}

export function mockError(
  status: number,
  code: string,
  message: string,
  details?: Record<string, unknown>,
): MockResponse {
  return { status, body: { error: { code, message, ...(details ? { details } : {}) } } };
}
