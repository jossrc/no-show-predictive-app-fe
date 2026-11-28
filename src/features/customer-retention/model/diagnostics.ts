import type { PriorityClientList } from '@/features/customer-retention/api/retention.contract';
import type { RetentionQuery } from '@/features/customer-retention/model/query';
import { toPriorityClientParams } from '@/features/customer-retention/model/urls';
import type { ApiResult } from '@/lib/api/result';
import {
  type DiagnosticSection,
  diagnosticSection,
  responseSections,
} from '@/lib/diagnostics/sections';

/** Diagnóstico de desarrollo del listado de clientes prioritarios (solo campos de la respuesta). */
function listStateSections(list: PriorityClientList | null): DiagnosticSection[] {
  if (!list) return [];
  const policy = list.experimentalRiskPolicy;
  return [
    diagnosticSection('Ventana y política', [
      ['window.ruleVersion', list.window.ruleVersion],
      ['window.hours', list.window.hours],
      ['window.startExclusive', list.window.startExclusive],
      ['window.endInclusive', list.window.endInclusive],
      ['window.timeZone', list.window.timeZone],
      ['sort.semantics', list.sort.semantics],
      ['experimentalClassificationUnavailable', list.experimentalClassificationUnavailable],
      ['experimentalRiskPolicy.modelKey', policy?.modelKey],
      ['experimentalRiskPolicy.policyVersion', policy?.policyVersion],
      ['experimentalRiskPolicy.policyHash', policy?.policyHash],
      ['experimentalRiskPolicy.operationalUseAllowed', policy?.operationalUseAllowed],
      ['experimentalRiskPolicy.notice', policy?.notice],
      ['riskPolicyStatus', list.riskPolicyStatus],
      ['predictiveStoreAvailable', list.predictiveStoreAvailable],
      ['nextCursor', list.pagination.nextCursor ?? 'null'],
    ]),
    {
      title: 'Ejecuciones predictivas de la página',
      items: list.data.map((item) => ({
        label: `#${item.reservationId}`,
        value: `${item.prediction.modelKey} · ${item.prediction.predictionRunId}`,
      })),
    },
  ];
}

export function retentionListDiagnostics(
  query: RetentionQuery,
  result: ApiResult<PriorityClientList>,
): DiagnosticSection[] {
  return [
    diagnosticSection('Contexto de la pantalla', [
      ['Pantalla', 'Retención de clientes'],
      ['Funcionalidad', 'Clientes prioritarios'],
      ['Endpoint', 'GET /api/v1/retention/priority-clients'],
    ]),
    diagnosticSection('Parámetros enviados', Object.entries(toPriorityClientParams(query))),
    ...responseSections(result),
    ...listStateSections(result.ok ? result.data : null),
  ];
}
