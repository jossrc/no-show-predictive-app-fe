'use client';

import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import type { ImportResult } from '@/features/reservation-import/api/import.contract';
import { LocalPagination } from '@/features/reservation-import/components/LocalPagination';
import { formatCount, pageOf } from '@/features/reservation-import/model/import-view';
import { formatReservationLabel } from '@/features/reservations/model/labels';
import { RESERVATIONS_PATH } from '@/lib/routes';

type AcceptedReservation = ImportResult['acceptedReservations'][number];

const PAGE_SIZE = 50;

/**
 * Reservas incorporadas por este lote, con enlace a su detalle existente. El enlace se abre en una
 * pestaña nueva: el resumen de la importación no puede reconstruirse después de salir.
 */
export function AcceptedReservations({ items }: { items: AcceptedReservation[] }) {
  const [page, setPage] = useState(0);
  return (
    <div className="space-y-2 text-[13px]">
      <h3 className="font-medium">Reservas aceptadas</h3>
      <ul className="grid gap-x-4 gap-y-1 rounded-lg border px-3.5 py-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {pageOf(items, page, PAGE_SIZE).map((item) => (
          <li key={item.reservationId} className="flex items-baseline gap-2 tabular-nums">
            <span className="shrink-0 text-xs text-muted-foreground">
              Fila {formatCount(item.rowNumber)}
            </span>
            <Link
              href={`${RESERVATIONS_PATH}/${encodeURIComponent(item.reservationId)}`}
              target="_blank"
              rel="noopener"
              aria-label={`Ver detalle de ${formatReservationLabel(item.reservationId)} (se abre en una pestaña nueva)`}
              className="inline-flex min-w-0 items-center gap-1 font-medium break-all text-primary hover:underline"
            >
              #{item.reservationId}
              <ExternalLink aria-hidden="true" className="size-3 shrink-0" />
            </Link>
          </li>
        ))}
      </ul>
      <LocalPagination
        label="Paginación de reservas aceptadas"
        page={page}
        pageSize={PAGE_SIZE}
        total={items.length}
        noun="Reservas"
        onChange={setPage}
      />
    </div>
  );
}
