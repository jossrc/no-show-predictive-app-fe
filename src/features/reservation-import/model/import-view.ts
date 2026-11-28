import type {
  ImportBatchStatus,
  ImportResult,
} from '@/features/reservation-import/api/import.contract';
import type { ApiError, ApiResult } from '@/lib/api/result';
import { describeApiError } from '@/lib/errors/error-catalog';

/** Presentación del resultado de una importación. Los conteos son los del backend (sin recalcular). */

export const IMPORT_TITLE = 'Importación de reservas';

export type ImportTone = 'success' | 'warning' | 'neutral';

export const IMPORT_STATUS_TONES: Readonly<Record<ImportBatchStatus, ImportTone>> = {
  COMPLETED: 'success',
  COMPLETED_WITH_REJECTIONS: 'warning',
  NO_ROWS_ACCEPTED: 'neutral',
};

export const PREDICTION_AVAILABILITY_NOTE =
  'La importación no genera estimaciones. Las reservas aceptadas ya pueden consultarse en Reservas y, desde su detalle, solicitar una estimación. Algunas podrían no ser elegibles por falta de evidencia del momento en que se reservaron (por ejemplo, si fueron reprogramadas): eso no es un error de la importación.';

export const RESULT_PERSISTENCE_NOTE =
  'Este resumen solo está disponible mientras permanezcas en esta pantalla; no podrá consultarse más tarde. El detalle de cada reserva aceptada se abre en una pestaña nueva.';

export const SUMMARY_REASONS_NOTE =
  'Una fila puede tener varios motivos, por lo que la suma de filas por motivo puede superar el total de filas rechazadas.';

/** Errores generales del ARCHIVO (no se registra lote ni se procesa ninguna fila). */
const FILE_ERROR_CODES = new Set([
  'IMPORT_FILE_REQUIRED',
  'UNSUPPORTED_FILE_FORMAT',
  'FILE_CONTENT_MISMATCH',
  'EMPTY_FILE',
  'INVALID_FILE_ENCODING',
  'INVALID_FILE_STRUCTURE',
  'MISSING_REQUIRED_COLUMNS',
  'DUPLICATE_COLUMNS',
  'NO_DATA_ROWS',
  'TOO_MANY_ROWS',
  'SPREADSHEET_FORMULAS_NOT_ALLOWED',
  'SPREADSHEET_MACROS_NOT_ALLOWED',
  'SPREADSHEET_EXTERNAL_CONTENT_NOT_ALLOWED',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
]);

/** Sin respuesta interpretable: el archivo pudo haberse procesado o no. */
const UNCONFIRMED_CODES = new Set(['TIMEOUT', 'NETWORK_ERROR', 'INVALID_RESPONSE']);

export interface ImportErrorPresentation {
  title: string;
  description: string;
  /** Columnas faltantes o repetidas informadas por el backend. */
  columns: string[];
  /** Límite de filas informado por el backend (TOO_MANY_ROWS). */
  maxRows: number | null;
  /** true: el resultado es desconocido y no debe asumirse ningún rechazo. */
  unconfirmed: boolean;
}

/** Los mensajes del backend no siempre terminan en punto. */
function sentence(text: string): string {
  return /[.!?]$/.test(text.trim()) ? text.trim() : `${text.trim()}.`;
}

export function importErrorPresentation(error: ApiError): ImportErrorPresentation {
  const base = { columns: error.details?.columns ?? [], maxRows: error.details?.maxRows ?? null };
  if (UNCONFIRMED_CODES.has(error.code)) {
    return {
      ...base,
      title: 'No pudimos confirmar el resultado del procesamiento',
      description:
        'La comunicación se interrumpió antes de recibir la respuesta: el archivo pudo haberse procesado o no. Revisa el listado de reservas antes de volver a importarlo; las reservas ya incorporadas no se duplican.',
      unconfirmed: true,
    };
  }
  if (FILE_ERROR_CODES.has(error.code)) {
    const message =
      error.code === 'PAYLOAD_TOO_LARGE' && error.kind === 'http'
        ? 'El archivo supera el tamaño máximo admitido por el servicio de reservas.'
        : error.message;
    return {
      ...base,
      title: 'El archivo no se procesó',
      description: `${sentence(message)} No se incorporó ninguna reserva.`,
      unconfirmed: false,
    };
  }
  const { title, description } = describeApiError(error);
  return { ...base, title, description, unconfirmed: false };
}

/** Filas rechazadas en páginas locales (el resultado completo ya está en memoria). */
export function pageOf<T>(items: readonly T[], page: number, size: number): T[] {
  return items.slice(page * size, page * size + size);
}

export function pageCount(total: number, size: number): number {
  return Math.max(1, Math.ceil(total / size));
}

export function formatCount(value: number): string {
  return new Intl.NumberFormat('es-PE').format(value);
}

/** Último procesamiento de la pantalla (solo en memoria; no existe historial de lotes). */
export interface ImportAttempt {
  /** Incrementa con cada procesamiento (el resultado anterior se reemplaza). */
  id: number;
  fileName: string;
  result: ApiResult<ImportResult>;
}
