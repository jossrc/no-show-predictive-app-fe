import type { ImportResult } from '@/features/reservation-import/api/import.contract';
import type { ApiResult } from '@/lib/api/result';
import {
  type DiagnosticSection,
  diagnosticSection,
  responseSections,
} from '@/lib/diagnostics/sections';

/** Diagnóstico de desarrollo de una importación: datos técnicos del lote devueltos por la API. */
export function importDiagnostics(result: ApiResult<ImportResult>): DiagnosticSection[] {
  const batch = result.ok ? result.data : null;
  return [
    diagnosticSection('Contexto de la pantalla', [
      ['Pantalla', 'Importación de reservas'],
      ['Endpoint', 'POST /api/v1/reservation-imports'],
    ]),
    ...responseSections(result),
    ...(batch
      ? [
          diagnosticSection('Lote registrado', [
            ['batchId', batch.batchId],
            ['status', batch.status],
            ['contractVersion', batch.contractVersion],
            ['fileFormat', batch.fileFormat],
            ['fileSizeBytes', batch.fileSizeBytes],
            ['fileSha256', batch.fileSha256],
            ['predictionsGenerated', batch.predictionsGenerated],
            ['actorKind', batch.actorKind],
            ['notice', batch.notice],
          ]),
        ]
      : []),
  ];
}
