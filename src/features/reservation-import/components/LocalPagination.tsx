'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { formatCount, pageCount } from '@/features/reservation-import/model/import-view';

interface Props {
  label: string;
  page: number;
  pageSize: number;
  total: number;
  /** Sustantivo de los elementos en plural (p. ej. «filas»). */
  noun: string;
  onChange: (page: number) => void;
}

/**
 * Paginación local de un resultado ya recibido completo: limita los elementos renderizados en
 * lotes grandes sin volver a consultar al backend.
 */
export function LocalPagination({ label, page, pageSize, total, noun, onChange }: Props) {
  const pages = pageCount(total, pageSize);
  if (pages <= 1) return null;
  const start = page * pageSize + 1;
  const end = Math.min(total, start + pageSize - 1);
  return (
    <nav
      aria-label={label}
      className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-xs text-muted-foreground tabular-nums">
        {noun} {formatCount(start)}–{formatCount(end)} de {formatCount(total)}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page === 0}
          onClick={() => onChange(page - 1)}
        >
          <ChevronLeft aria-hidden="true" />
          Anterior
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= pages - 1}
          onClick={() => onChange(page + 1)}
        >
          Siguiente
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
