import { RetentionContactDialog } from '@/features/customer-retention/components/RetentionContactDialog';
import { RetentionStatusBadge } from '@/features/customer-retention/components/RetentionStatusBadge';
import type { PriorityClientRowView } from '@/features/customer-retention/model/priority-client-view';
import { RecordDetailLink } from '@/features/operational-optimization/components/BlockParts';
import {
  type RecordColumn,
  ResponsiveRecords,
} from '@/features/operational-optimization/components/ResponsiveRecords';
import { ImportedBadge } from '@/features/reservations/components/ImportedBadge';

const COLUMNS: RecordColumn<PriorityClientRowView>[] = [
  {
    key: 'client',
    header: 'Cliente y reserva',
    primary: true,
    cell: (row) => (
      <span className="tabular-nums">
        <span className="block font-medium">Cliente #{row.clientId}</span>
        <span className="block text-xs font-normal text-muted-foreground">
          Reserva #{row.reservationId}
        </span>
        {row.imported && <ImportedBadge className="mt-1.5" />}
      </span>
    ),
  },
  {
    key: 'appointment',
    header: 'Fecha y hora',
    className: 'whitespace-nowrap',
    cell: (row) => (
      <span className="tabular-nums">
        <span className="text-muted-foreground">{row.weekday} </span>
        {row.date} · {row.time}
      </span>
    ),
  },
  { key: 'clinic', header: 'Sede', className: 'whitespace-nowrap', cell: (row) => row.clinicLabel },
  {
    key: 'estimate',
    header: 'Banda y estimación',
    className: 'whitespace-nowrap',
    cell: (row) => (
      <span className="text-[13px]">
        <span className="block font-medium">{row.bandLabel ?? 'Sin banda'}</span>
        <span className="block text-xs text-muted-foreground tabular-nums">
          {row.modelLabel} · {row.estimateText}
        </span>
      </span>
    ),
  },
  {
    key: 'retention',
    header: 'Gestión de retención',
    cell: (row) => (
      <RetentionStatusBadge
        status={row.retentionStatus}
        label={row.retentionLabel}
        contactedAtText={row.contactedAtText}
      />
    ),
  },
];

function RowActions({ row }: { row: PriorityClientRowView }) {
  return (
    <>
      <RetentionContactDialog
        reservationId={row.reservationId}
        context={row.context}
        confirmation={row.confirmation}
        request={row.contactRequest}
      />
      <RecordDetailLink href={row.detailHref} reservationId={row.reservationId} />
    </>
  );
}

/**
 * Una fila por RESERVA (tabla en escritorio, tarjetas en móvil): un cliente con varias citas
 * elegibles aparece varias veces. Sin datos personales fuera del contrato.
 */
export function PriorityClientsTable({
  rows,
  caption,
}: {
  rows: PriorityClientRowView[];
  caption: string;
}) {
  return (
    <ResponsiveRecords
      rows={rows}
      rowKey={(row) => row.reservationId}
      columns={COLUMNS}
      caption={caption}
      actions={(row) => <RowActions row={row} />}
    />
  );
}
