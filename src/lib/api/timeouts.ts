/**
 * Presupuestos de espera por tipo de operación (ms). Superan los del backend
 * (ML: 5 s inferencia, 10 s explicación) para que el backend responda su propio 504.
 */
export const API_TIMEOUTS = {
  health: 5_000,
  read: 10_000,
  modelCatalog: 15_000,
  explanation: 25_000,
  prediction: 30_000,
  /** POST operativos (HU-06/07/08): solo insertan en el almacén de la app, sin llamar a ML. */
  operationalWrite: 15_000,
  /** Importación de un archivo: lectura, validación por fila y persistencia en una transacción. */
  fileImport: 90_000,
  /** Exportación CSV completa (incluye la transferencia del archivo en streaming). */
  fileExport: 120_000,
  /** Registro de una acción de retención: solo inserta en el almacén de la app. */
  retentionWrite: 15_000,
} as const;
