import { DatabaseZap, ShieldOff } from 'lucide-react';

import { DevelopmentDiagnostics } from '@/components/diagnostics/DevelopmentDiagnostics';
import { EmptyState } from '@/components/shared/EmptyState';
import { Notice } from '@/components/shared/Notice';
import { RefreshButton } from '@/components/shared/RefreshButton';
import type { PriorityClientList } from '@/features/customer-retention/api/retention.contract';
import { listPriorityClients } from '@/features/customer-retention/api/retention.server';
import { ExportPriorityClientsButton } from '@/features/customer-retention/components/ExportPriorityClientsButton';
import {
  EmptyResults,
  ListError,
  WindowSummary,
} from '@/features/customer-retention/components/PriorityClientsStates';
import { PriorityClientsTable } from '@/features/customer-retention/components/PriorityClientsTable';
import { retentionListDiagnostics } from '@/features/customer-retention/model/diagnostics';
import {
  EXCEL_TEXT_NOTE,
  EXPERIMENTAL_POLICY_NOTE,
  EXPORT_SCOPE_NOTE,
} from '@/features/customer-retention/model/labels';
import { toPriorityClientRowView } from '@/features/customer-retention/model/priority-client-view';
import type { RetentionQuery } from '@/features/customer-retention/model/query';
import {
  buildExportHref,
  currentRetentionHref,
  retentionPageHrefs,
  retentionPageNumber,
} from '@/features/customer-retention/model/urls';
import { resolveModelIdentity } from '@/features/prediction-models/model/model-identity';
import { CursorPagination } from '@/features/reservations/components/CursorPagination';
import type { DiagnosticSection } from '@/lib/diagnostics/sections';

const SUBJECT = 'Clientes prioritarios';

function Toolbar({
  list,
  query,
  diagnostics,
}: {
  list: PriorityClientList;
  query: RetentionQuery;
  diagnostics: DiagnosticSection[];
}) {
  return (
    <div className="flex flex-col gap-3 border-b px-5 py-3 sm:flex-row sm:items-start sm:justify-between">
      <WindowSummary list={list} />
      <div className="flex items-start gap-1.5 sm:justify-end">
        {!list.experimentalClassificationUnavailable && (
          <ExportPriorityClientsButton href={buildExportHref(query)} />
        )}
        <DevelopmentDiagnostics subject={SUBJECT} sections={diagnostics} />
      </div>
    </div>
  );
}

function ListNotes({ storeAvailable }: { storeAvailable: boolean }) {
  return (
    <div className="space-y-2 border-b px-5 py-3">
      {storeAvailable ? (
        <Notice>{EXPERIMENTAL_POLICY_NOTE}</Notice>
      ) : (
        <Notice tone="warning" title="Estimaciones no disponibles por ahora">
          No podemos consultar las estimaciones registradas: el listado puede estar incompleto.
        </Notice>
      )}
      <p className="text-xs text-pretty text-muted-foreground">
        {EXPORT_SCOPE_NOTE} {EXCEL_TEXT_NOTE}
      </p>
    </div>
  );
}

function StoreUnavailable() {
  return (
    <EmptyState
      icon={DatabaseZap}
      title="No es posible identificar clientes prioritarios"
      description="Las estimaciones no están disponibles en este momento. Intenta actualizar más tarde."
      action={<RefreshButton label="Reintentar" size="sm" />}
    />
  );
}

function Results({ list, query }: { list: PriorityClientList; query: RetentionQuery }) {
  const model = resolveModelIdentity(query.modelKey).label;
  const rows = list.data.map((item) =>
    toPriorityClientRowView(item, { backHref: currentRetentionHref(query) }),
  );
  const pages = retentionPageHrefs(query, list.pagination.nextCursor);
  const empty = list.predictiveStoreAvailable ? (
    <EmptyResults query={query} model={model} />
  ) : (
    <StoreUnavailable />
  );
  return (
    <>
      <ListNotes storeAvailable={list.predictiveStoreAvailable} />
      {rows.length === 0 ? (
        empty
      ) : (
        <PriorityClientsTable rows={rows} caption={`Clientes prioritarios según ${model}`} />
      )}
      <div className="border-t px-5 py-3">
        <CursorPagination
          label="Paginación de clientes prioritarios"
          pageNumber={retentionPageNumber(query)}
          previousHref={pages.previous}
          nextHref={pages.next}
          firstHref={pages.first}
          rowCount={rows.length}
          pageSize={list.pagination.limit}
        />
      </div>
    </>
  );
}

/**
 * Clientes prioritarios del modelo elegido. Solo lecturas (no genera predicciones). La
 * elegibilidad, la ventana y la banda las determina el backend; aquí solo se presentan.
 */
export async function PriorityClientsResults({ query }: { query: RetentionQuery }) {
  const result = await listPriorityClients(query);
  const diagnostics = retentionListDiagnostics(query, result);
  if (!result.ok) {
    return (
      <>
        <div className="flex justify-end border-b px-5 py-2 empty:hidden">
          <DevelopmentDiagnostics subject={SUBJECT} sections={diagnostics} />
        </div>
        <ListError error={result.error} query={query} diagnostics={diagnostics} />
      </>
    );
  }
  const list = result.data;
  const model = resolveModelIdentity(query.modelKey).label;
  return (
    <>
      <Toolbar list={list} query={query} diagnostics={diagnostics} />
      {list.experimentalClassificationUnavailable ? (
        // Sin política vigente para el modelo: no se clasifica; NO equivale a «sin riesgo alto».
        <EmptyState
          icon={ShieldOff}
          title="Sin política experimental vigente"
          description={`No existe una política experimental vigente para ${model}, por lo que no es posible identificar clientes prioritarios con este modelo. Esto no significa que no haya reservas con riesgo alto.`}
        />
      ) : (
        <Results list={list} query={query} />
      )}
    </>
  );
}
