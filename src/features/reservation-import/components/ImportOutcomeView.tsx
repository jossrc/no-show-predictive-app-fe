'use client';

import { CircleCheck, CircleSlash, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';

import { ClientDiagnostics } from '@/components/diagnostics/ClientDiagnostics';
import { ApiErrorNotice } from '@/components/shared/ApiErrorNotice';
import { Notice } from '@/components/shared/Notice';
import type { ImportResult } from '@/features/reservation-import/api/import.contract';
import { AcceptedReservations } from '@/features/reservation-import/components/AcceptedReservations';
import { RejectedRows } from '@/features/reservation-import/components/RejectedRows';
import { importDiagnostics } from '@/features/reservation-import/model/diagnostics';
import {
  formatCount,
  IMPORT_STATUS_TONES,
  type ImportAttempt,
  importErrorPresentation,
  PREDICTION_AVAILABILITY_NOTE,
  RESULT_PERSISTENCE_NOTE,
  SUMMARY_REASONS_NOTE,
} from '@/features/reservation-import/model/import-view';
import type { ApiError } from '@/lib/api/result';
import { formatLimaDateTime } from '@/lib/dates/lima';
import { cn } from '@/lib/utils';

const STATUS_ICONS = { success: CircleCheck, warning: TriangleAlert, neutral: CircleSlash };
const STATUS_ICON_CLASSES = {
  success: 'text-success',
  warning: 'text-warning',
  neutral: 'text-muted-foreground',
};

/** Resultado del último procesamiento. Al aparecer recibe el foco para anunciarse. */
export function ImportOutcomeView({ attempt }: { attempt: ImportAttempt }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  useEffect(() => headingRef.current?.focus(), []);

  const { result } = attempt;
  return (
    <section
      aria-labelledby={headingId}
      className="rounded-xl border bg-card text-card-foreground shadow-surface"
    >
      <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
        <div className="min-w-0 space-y-1">
          <h2
            id={headingId}
            ref={headingRef}
            tabIndex={-1}
            className="text-base font-semibold tracking-tight outline-none"
          >
            Resultado del procesamiento
          </h2>
          <p className="text-[13px] break-all text-muted-foreground">{attempt.fileName}</p>
        </div>
        <ClientDiagnostics subject="Importación de reservas" sections={importDiagnostics(result)} />
      </div>
      {result.ok ? <ImportSummary result={result.data} /> : <ImportError error={result.error} />}
    </section>
  );
}

function ImportError({ error }: { error: ApiError }) {
  const view = importErrorPresentation(error);
  return (
    <div className="space-y-3 px-5 py-4">
      <ApiErrorNotice error={error} title={view.title} description={view.description} />
      {view.columns.length > 0 && (
        <div className="text-[13px]">
          <p className="font-medium">
            {error.code === 'DUPLICATE_COLUMNS' ? 'Columnas repetidas' : 'Columnas faltantes'}
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            {view.columns.map((column) => (
              <li key={column}>
                <code className="rounded-md border bg-surface-subtle px-1.5 py-0.5 font-mono text-xs">
                  {column}
                </code>
              </li>
            ))}
          </ul>
        </div>
      )}
      {view.maxRows !== null && (
        <p className="text-[13px] text-muted-foreground">
          Máximo admitido por archivo: {formatCount(view.maxRows)} filas. Divide el archivo e
          impórtalo en partes.
        </p>
      )}
    </div>
  );
}

function Stat({ term, value, className }: { term: string; value: number; className?: string }) {
  return (
    <div className="min-w-0 rounded-lg border bg-surface-subtle px-3.5 py-3">
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className={cn('mt-0.5 text-xl font-semibold tabular-nums', className)}>
        {formatCount(value)}
      </dd>
    </div>
  );
}

function ImportSummary({ result }: { result: ImportResult }) {
  const tone = IMPORT_STATUS_TONES[result.status];
  const Icon = STATUS_ICONS[tone];
  return (
    <div className="space-y-5 px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[13px]">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Icon aria-hidden="true" className={cn('size-4', STATUS_ICON_CLASSES[tone])} />
          {result.statusLabel}
        </span>
        <span className="text-muted-foreground tabular-nums">
          Procesado el {formatLimaDateTime(result.processedAt)}
        </span>
      </div>
      <dl className="grid grid-cols-3 gap-2 sm:gap-3">
        <Stat term="Procesados" value={result.totalRows} />
        <Stat term="Aceptados" value={result.acceptedRows} />
        <Stat
          term="Rechazados"
          value={result.rejectedRows}
          className={result.rejectedRows > 0 ? 'text-destructive' : undefined}
        />
      </dl>
      <div className="space-y-2">
        {result.acceptedRows > 0 && <Notice>{PREDICTION_AVAILABILITY_NOTE}</Notice>}
        {result.ignoredColumns.length > 0 && (
          <Notice title="Columnas ignoradas">
            No forman parte del formato de importación y no se almacenaron:{' '}
            {result.ignoredColumns.join(', ')}.
          </Notice>
        )}
        <p className="text-xs text-pretty text-muted-foreground">{RESULT_PERSISTENCE_NOTE}</p>
      </div>
      {result.rejectionSummary.length > 0 && (
        <div className="text-[13px]">
          <h3 className="font-medium">Motivos de rechazo</h3>
          <ul className="mt-2 divide-y rounded-lg border">
            {result.rejectionSummary.map((item) => (
              <li key={item.code} className="flex items-baseline justify-between gap-4 px-3.5 py-2">
                <span className="text-pretty">{item.message}</span>
                <span className="shrink-0 text-muted-foreground tabular-nums">
                  {formatCount(item.rows)} {item.rows === 1 ? 'fila' : 'filas'}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-muted-foreground">{SUMMARY_REASONS_NOTE}</p>
        </div>
      )}
      {result.rejectedRowDetails.length > 0 && <RejectedRows rows={result.rejectedRowDetails} />}
      {result.acceptedReservations.length > 0 && (
        <AcceptedReservations items={result.acceptedReservations} />
      )}
    </div>
  );
}
