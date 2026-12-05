/**
 * Límite de tamaño que aplica ESTA aplicación antes de enviar un archivo. El backend es la
 * autoridad (por defecto 5 MiB, configurable hasta 20 MiB, y su propio límite de filas): el valor
 * local debe configurarse igual que `RESERVATION_IMPORT_MAX_FILE_BYTES` del backend.
 */
export const MIB = 1024 * 1024;
export const DEFAULT_IMPORT_MAX_FILE_BYTES = 5 * MIB;
export const IMPORT_MAX_FILE_BYTES_CEILING = 20 * MIB;
/** Margen para boundaries y cabeceras del envoltorio multipart. */
export const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

export interface ImportFileLimits {
  maxFileBytes: number;
  /** Tamaño máximo de la solicitud multipart completa (archivo + envoltorio). */
  maxRequestBytes: number;
}

/** Valor ausente o fuera de rango ⇒ valor predeterminado del backend. */
export function resolveImportLimits(raw: string | undefined): ImportFileLimits {
  const text = raw?.trim() ?? '';
  const value = /^\d{1,9}$/.test(text) ? Number(text) : NaN;
  const maxFileBytes =
    value >= 1 && value <= IMPORT_MAX_FILE_BYTES_CEILING ? value : DEFAULT_IMPORT_MAX_FILE_BYTES;
  return { maxFileBytes, maxRequestBytes: maxFileBytes + MULTIPART_OVERHEAD_BYTES };
}

const sizeFormatter = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 1 });

/** `1,2 MB`, `840 KB` o `512 bytes` (unidades binarias, como los límites del backend). */
export function formatFileSize(bytes: number): string {
  if (bytes >= MIB) return `${sizeFormatter.format(bytes / MIB)} MB`;
  if (bytes >= 1024) return `${sizeFormatter.format(bytes / 1024)} KB`;
  return `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`;
}
