import { formatFileSize } from '@/features/reservation-import/model/limits';

/**
 * Validación PRELIMINAR del archivo (existencia, extensión y tamaño). El contenido lo valida
 * exclusivamente el backend: aquí no se interpretan filas ni hojas de cálculo.
 */
export const IMPORT_EXTENSIONS = ['.csv', '.xlsx'] as const;
export const IMPORT_ACCEPT = IMPORT_EXTENSIONS.join(',');

export type ImportFileProblem = 'MISSING' | 'UNSUPPORTED_EXTENSION' | 'EMPTY' | 'TOO_LARGE';

export function hasImportExtension(name: string): boolean {
  const lower = name.toLowerCase();
  return IMPORT_EXTENSIONS.some((extension) => lower.endsWith(extension));
}

export function checkImportFile(
  file: { name: string; size: number } | null,
  maxFileBytes: number,
): ImportFileProblem | null {
  if (!file) return 'MISSING';
  if (!hasImportExtension(file.name)) return 'UNSUPPORTED_EXTENSION';
  if (file.size === 0) return 'EMPTY';
  if (file.size > maxFileBytes) return 'TOO_LARGE';
  return null;
}

export function importFileProblemMessage(problem: ImportFileProblem, maxFileBytes: number): string {
  switch (problem) {
    case 'MISSING':
      return 'Selecciona un archivo .csv o .xlsx.';
    case 'UNSUPPORTED_EXTENSION':
      return 'Formato no admitido: solo se aceptan archivos CSV (.csv) o Excel (.xlsx).';
    case 'EMPTY':
      return 'El archivo está vacío.';
    case 'TOO_LARGE':
      return `El archivo supera el tamaño máximo permitido (${formatFileSize(maxFileBytes)}).`;
  }
}
