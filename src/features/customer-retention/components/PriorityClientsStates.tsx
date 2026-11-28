import { SearchX, UserRoundCheck } from 'lucide-react';
import Link from 'next/link';

import { ApiErrorNotice } from '@/components/shared/ApiErrorNotice';
import { EmptyState } from '@/components/shared/EmptyState';
import { RefreshButton } from '@/components/shared/RefreshButton';
import { Button } from '@/components/ui/button';
import type { PriorityClientList } from '@/features/customer-retention/api/retention.contract';
import {
  DEFAULT_RETENTION_FILTERS,
  type RetentionQuery,
} from '@/features/customer-retention/model/query';
import { buildRetentionHref } from '@/features/customer-retention/model/urls';
import type { ApiError } from '@/lib/api/result';
import { formatLimaDateTime } from '@/lib/dates/lima';
import type { DiagnosticSection } from '@/lib/diagnostics/sections';
import { describeApiError } from '@/lib/errors/error-catalog';
import { RETENTION_PATH } from '@/lib/routes';

function linkButton(href: string, label: string) {
  return (
    <Button asChild size="sm" variant="outline">
      <Link href={href}>{label}</Link>
    </Button>
  );
}

/** Errores localizados: nunca se degradan a «no hay clientes prioritarios». */
export function ListError({
  error,
  query,
  diagnostics,
}: {
  error: ApiError;
  query: RetentionQuery;
  diagnostics: DiagnosticSection[];
}) {
  const common = { error, diagnostics, className: 'm-4' };
  if (error.code === 'INVALID_CURSOR') {
    return (
      <ApiErrorNotice
        {...common}
        action={linkButton(buildRetentionHref(query), 'Ir a la primera página')}
      />
    );
  }
  if (error.code === 'UNKNOWN_CLINIC') {
    const withoutClinic = buildRetentionHref({ ...query, clinicId: null });
    return (
      <ApiErrorNotice {...common} action={linkButton(withoutClinic, 'Quitar filtro de sede')} />
    );
  }
  if (error.code === 'REQUEST_VALIDATION_ERROR') {
    return (
      <ApiErrorNotice {...common} action={linkButton(RETENTION_PATH, 'Restablecer filtros')} />
    );
  }
  if (error.code === 'PERSISTENCE_UNAVAILABLE') {
    return (
      <ApiErrorNotice
        {...common}
        title="Estimaciones no disponibles por ahora"
        description="No podemos consultar las estimaciones registradas, por lo que no es posible identificar clientes prioritarios en este momento."
        action={<RefreshButton label="Reintentar" size="sm" />}
      />
    );
  }
  const { retryable } = describeApiError(error);
  return (
    <ApiErrorNotice
      {...common}
      title="No pudimos cargar los clientes prioritarios"
      description={retryable ? 'Intenta actualizar la información.' : undefined}
      action={retryable ? <RefreshButton label="Reintentar" size="sm" /> : null}
    />
  );
}

export function WindowSummary({ list }: { list: PriorityClientList }) {
  return (
    <p className="text-sm font-medium tabular-nums">
      Citas del {formatLimaDateTime(list.window.startExclusive)} al{' '}
      {formatLimaDateTime(list.window.endInclusive)}
      <span className="block text-xs font-normal text-muted-foreground">
        Horario de Lima · ventana móvil de {list.window.hours} horas
      </span>
    </p>
  );
}

export function EmptyResults({ query, model }: { query: RetentionQuery; model: string }) {
  if (query.cursor) {
    return (
      <EmptyState
        icon={SearchX}
        title="Esta página ya no tiene registros"
        description="Los resultados cambiaron desde la última consulta."
        action={linkButton(buildRetentionHref(query), 'Ir a la primera página')}
      />
    );
  }
  const isDefault = buildRetentionHref(query) === buildRetentionHref(DEFAULT_RETENTION_FILTERS);
  return (
    <EmptyState
      icon={UserRoundCheck}
      title="No hay clientes prioritarios"
      description={`No encontramos reservas con banda relativa Alta según ${model} dentro de las próximas 72 horas con los filtros aplicados.`}
      action={isDefault ? null : linkButton(RETENTION_PATH, 'Restablecer filtros')}
    />
  );
}
