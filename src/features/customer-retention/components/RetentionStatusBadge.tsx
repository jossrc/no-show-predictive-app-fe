import { Clock3, MailCheck } from 'lucide-react';

import type { RetentionStatus } from '@/features/customer-retention/api/retention.contract';
import { cn } from '@/lib/utils';

interface Props {
  status: RetentionStatus;
  label: string;
  /** Fecha y hora de contacto (Lima), solo con campaña registrada. */
  contactedAtText: string | null;
  className?: string;
}

/**
 * Estado de la gestión de retención de la reserva. El texto comunica el estado (el icono y el
 * color son secundarios) y es independiente del estado de la reserva en la agenda.
 */
export function RetentionStatusBadge({ status, label, contactedAtText, className }: Props) {
  if (status === 'PENDING') {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 text-[13px] whitespace-nowrap text-muted-foreground',
          className,
        )}
      >
        <Clock3 aria-hidden="true" className="size-3.5" />
        {label}
      </span>
    );
  }
  return (
    // En tarjetas (móvil/tablet) el valor se alinea a la derecha y puede ajustarse en dos líneas.
    <span
      className={cn(
        'inline-flex flex-col items-end gap-1 text-right lg:items-start lg:text-left',
        className,
      )}
    >
      <span className="inline-flex min-h-6 w-fit items-center gap-1.5 rounded-full border border-transparent bg-accent px-2.5 py-0.5 text-xs font-medium text-accent-foreground">
        <MailCheck aria-hidden="true" className="size-3.5" />
        {label}
      </span>
      {contactedAtText && (
        <span className="text-xs text-muted-foreground tabular-nums lg:whitespace-nowrap">
          Registrada el {contactedAtText}
        </span>
      )}
    </span>
  );
}
