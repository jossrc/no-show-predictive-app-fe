import type { Metadata } from 'next';
import { Suspense } from 'react';

import { Notice } from '@/components/shared/Notice';
import { PageHeader } from '@/components/shared/PageHeader';
import { RefreshButton } from '@/components/shared/RefreshButton';
import { PriorityClientsResults } from '@/features/customer-retention/components/PriorityClientsResults';
import { RetentionFilters } from '@/features/customer-retention/components/RetentionFilters';
import { PRIORITY_SCOPE_TEXT, RETENTION_TITLE } from '@/features/customer-retention/model/labels';
import { parseRetentionParams } from '@/features/customer-retention/model/query';
import { buildRetentionHref, currentRetentionHref } from '@/features/customer-retention/model/urls';
import { OperationalBlock } from '@/features/operational-optimization/components/OperationalBlock';
import { OperationalTableSkeleton } from '@/features/operational-optimization/components/OperationalSkeletons';
import type { RawSearchParams } from '@/features/reservations/model/list-query';

export const metadata: Metadata = { title: RETENTION_TITLE };

/**
 * Clientes prioritarios para retención: reservas próximas con banda relativa Alta del modelo
 * elegido. Solo lecturas al renderizar (no se generan predicciones); el registro de una acción de
 * retención requiere confirmación explícita.
 */
export default async function CustomerRetentionPage({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const { query, notices } = parseRetentionParams(await searchParams);

  return (
    <>
      <PageHeader
        title={RETENTION_TITLE}
        description="Identifica las reservas próximas con mayor riesgo relativo de inasistencia, exporta el listado y registra las acciones de retención ya realizadas."
        actions={<RefreshButton />}
      />
      <RetentionFilters key={`filters:${buildRetentionHref(query)}`} initial={query} />
      {notices.length > 0 && (
        <Notice tone="warning" title="Ajustamos algunos filtros" className="mb-4">
          <ul className="list-disc pl-4">
            {notices.map((notice) => (
              <li key={notice}>{notice}</li>
            ))}
          </ul>
        </Notice>
      )}
      <OperationalBlock title="Clientes prioritarios" description={PRIORITY_SCOPE_TEXT}>
        <Suspense
          key={`priority:${currentRetentionHref(query)}`}
          fallback={<OperationalTableSkeleton label="Cargando clientes prioritarios…" />}
        >
          <PriorityClientsResults query={query} />
        </Suspense>
      </OperationalBlock>
    </>
  );
}
