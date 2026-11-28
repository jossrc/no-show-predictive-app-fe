'use client';

import { useState } from 'react';

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { ImportResult } from '@/features/reservation-import/api/import.contract';
import { LocalPagination } from '@/features/reservation-import/components/LocalPagination';
import { formatCount, pageOf } from '@/features/reservation-import/model/import-view';

type RejectedRow = ImportResult['rejectedRowDetails'][number];

const PAGE_SIZE = 25;
const WHOLE_ROW = 'Fila completa';
const WITHOUT_ID = 'Sin identificador';

/** Una fila puede tener varios errores: cada error ocupa una línea dentro de su fila. */
function RowsTable({ rows }: { rows: RejectedRow[] }) {
  return (
    <Table>
      <caption className="sr-only">Filas rechazadas y sus motivos</caption>
      <TableHeader className="bg-surface-subtle">
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-3.5">Fila</TableHead>
          <TableHead>Reserva</TableHead>
          <TableHead>Campo</TableHead>
          <TableHead className="pr-3.5">Motivo</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.flatMap((row) =>
          row.errors.map((error, index) => (
            <TableRow key={`${row.rowNumber}-${index}`}>
              {index === 0 && (
                <>
                  <TableCell rowSpan={row.errors.length} className="pl-3.5 align-top tabular-nums">
                    {formatCount(row.rowNumber)}
                  </TableCell>
                  <TableCell rowSpan={row.errors.length} className="align-top tabular-nums">
                    {row.reservationId ? `#${row.reservationId}` : WITHOUT_ID}
                  </TableCell>
                </>
              )}
              <TableCell className="align-top">
                {error.field ? <code className="font-mono text-xs">{error.field}</code> : WHOLE_ROW}
              </TableCell>
              <TableCell className="pr-3.5 align-top whitespace-normal">{error.message}</TableCell>
            </TableRow>
          )),
        )}
      </TableBody>
    </Table>
  );
}

function RowsCards({ rows }: { rows: RejectedRow[] }) {
  return (
    <ul className="divide-y" aria-label="Filas rechazadas y sus motivos">
      {rows.map((row) => (
        <li key={row.rowNumber} className="space-y-1.5 px-3.5 py-3 text-[13px]">
          <p className="font-medium tabular-nums">
            Fila {formatCount(row.rowNumber)} ·{' '}
            {row.reservationId ? `Reserva #${row.reservationId}` : WITHOUT_ID}
          </p>
          <ul className="space-y-1">
            {row.errors.map((error, index) => (
              <li key={index} className="text-pretty">
                <span className="text-muted-foreground">{error.field ?? WHOLE_ROW}: </span>
                {error.message}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

/** Rechazos individuales por fila (la importación continúa con las filas válidas). */
export function RejectedRows({ rows }: { rows: RejectedRow[] }) {
  const [page, setPage] = useState(0);
  const visible = pageOf(rows, page, PAGE_SIZE);
  return (
    <div className="space-y-2 text-[13px]">
      <h3 className="font-medium">Filas rechazadas</h3>
      <div className="overflow-hidden rounded-lg border">
        <div className="hidden md:block">
          <RowsTable rows={visible} />
        </div>
        <div className="md:hidden">
          <RowsCards rows={visible} />
        </div>
      </div>
      <LocalPagination
        label="Paginación de filas rechazadas"
        page={page}
        pageSize={PAGE_SIZE}
        total={rows.length}
        noun="Filas"
        onChange={setPage}
      />
    </div>
  );
}
