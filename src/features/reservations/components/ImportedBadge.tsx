import { FileInput } from 'lucide-react';

import { IMPORTED_BADGE_TEXT } from '@/features/reservations/model/labels';
import { cn } from '@/lib/utils';

/**
 * Procedencia discreta de una reserva incorporada desde un archivo. Solo se muestra con
 * `origin = IMPORT`; las reservas de la fuente principal no llevan marca.
 */
export function ImportedBadge({ className }: { className?: string }) {
  return (
    <span
      title="Reserva incorporada desde un archivo"
      className={cn(
        'inline-flex h-6 w-fit items-center gap-1.5 rounded-full border bg-surface-subtle px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground',
        className,
      )}
    >
      <FileInput aria-hidden="true" className="size-3.5" />
      {IMPORTED_BADGE_TEXT}
    </span>
  );
}
