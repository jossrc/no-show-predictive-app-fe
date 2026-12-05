'use client';

import { LoaderCircle, MailCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { ApiErrorNotice } from '@/components/shared/ApiErrorNotice';
import { DescriptionList } from '@/components/shared/DescriptionList';
import { Notice } from '@/components/shared/Notice';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  recordRetentionContactAction,
  type RetentionContactOutcome,
} from '@/features/customer-retention/api/retention.actions';
import type { RecordRetentionContactRequest } from '@/features/customer-retention/api/retention.contract';
import { retentionErrorText } from '@/features/customer-retention/model/errors';
import {
  CONTACT_CONFIRMATION,
  REGISTER_CAMPAIGN_LABEL,
} from '@/features/customer-retention/model/labels';
import { useOperationalWrite } from '@/features/operational-optimization/components/use-operational-write';
import { WriteResultMessage } from '@/features/operational-optimization/components/WriteResultMessage';
import { validationMessages } from '@/features/prediction-models/model/validation-messages';
import type { ApiResult } from '@/lib/api/result';
import { formatLimaDateTime } from '@/lib/dates/lima';

const TITLE = 'Registrar campaña de retención';

interface Props {
  reservationId: string;
  /** Contexto visible y accesible (cliente, reserva, fecha y sede). */
  context: string;
  /** Datos de la fila que se confirman: cliente, reserva, fecha, sede, modelo, estimación y banda. */
  confirmation: { term: string; value: string }[];
  /** Cuerpo exacto del POST (de la fila mostrada); null si la reserva ya no admite la acción. */
  request: RecordRetentionContactRequest | null;
}

/**
 * Registro de una acción de retención ya realizada, con confirmación explícita. Cancelar o cerrar
 * no escribe nada. Tras la respuesta del backend, la ruta se vuelve a consultar (la fila puede
 * cambiar de estado o salir del listado filtrado); el resultado también se anuncia con un aviso
 * para que no se pierda si la fila desaparece.
 */
export function RetentionContactDialog({ reservationId, context, confirmation, request }: Props) {
  const [open, setOpen] = useState(false);
  // Tras registrar, la fila deja de ofrecer la acción: el diálogo abierto sigue visible.
  if (!request && !open) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {request && (
        <DialogTrigger asChild>
          <Button size="sm" aria-label={`${REGISTER_CAMPAIGN_LABEL} · ${context}`}>
            <MailCheck aria-hidden="true" />
            {REGISTER_CAMPAIGN_LABEL}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{TITLE}</DialogTitle>
          <DialogDescription className="tabular-nums">{context}</DialogDescription>
        </DialogHeader>
        {open && (
          <DialogBody reservationId={reservationId} confirmation={confirmation} request={request} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function DialogBody({
  reservationId,
  confirmation,
  request,
}: Pick<Props, 'reservationId' | 'confirmation' | 'request'>) {
  const router = useRouter();
  const write = useOperationalWrite<RetentionContactOutcome>();
  // Una sola escritura por apertura: tras cualquier respuesta, la información vigente se consulta
  // de nuevo (GET) y una nueva acción exige volver a abrir el diálogo con la fila actualizada.
  const settled = write.result !== null;

  const confirm = () => {
    if (!request || settled) return;
    write.submit(
      () => recordRetentionContactAction(reservationId, request),
      (outcome) => {
        if (outcome.ok)
          toast.success(successTitle(outcome.data), { description: successText(outcome.data) });
      },
    );
  };

  return (
    <div className="space-y-4">
      <DescriptionList items={confirmation} />
      {write.result && (
        <div aria-live="polite">
          <RetentionWriteMessage result={write.result} onRefreshState={() => router.refresh()} />
        </div>
      )}
      {!settled && (
        <Notice tone="warning" title="Confirma el registro">
          <p>{CONTACT_CONFIRMATION}</p>
          <p className="mt-1">{validationMessages().highBandNotice}</p>
        </Notice>
      )}
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline" disabled={write.pending}>
            {settled ? 'Cerrar' : 'Cancelar'}
          </Button>
        </DialogClose>
        {!settled && (
          <Button onClick={confirm} disabled={!request || write.pending} aria-busy={write.pending}>
            {write.pending && <LoaderCircle aria-hidden="true" className="animate-spin" />}
            {write.pending ? 'Registrando…' : 'Confirmar registro'}
          </Button>
        )}
      </DialogFooter>
    </div>
  );
}

function successTitle(outcome: RetentionContactOutcome): string {
  return outcome.replayed ? 'La campaña ya estaba registrada' : 'Campaña de retención registrada';
}

function successText(outcome: RetentionContactOutcome): string {
  // La hora termina en «p. m.»: el texto se ordena para no duplicar el punto final.
  return `El sistema no envió ninguna comunicación. Registrada el ${formatLimaDateTime(outcome.contactedAt)}`;
}

/** 201/200, conflictos con motivos del backend o resultado no confirmado (timeout). */
function RetentionWriteMessage({
  result,
  onRefreshState,
}: {
  result: ApiResult<RetentionContactOutcome>;
  onRefreshState: () => void;
}) {
  if (result.ok) {
    return (
      <WriteResultMessage
        result={result}
        successTitle={successTitle(result.data)}
        replayedTitle={successTitle(result.data)}
        successText={successText(result.data)}
        onRefreshState={onRefreshState}
      />
    );
  }
  const text = retentionErrorText(result.error);
  if (!text.title && text.reasons.length === 0) {
    return (
      <WriteResultMessage
        result={result}
        successTitle=""
        replayedTitle=""
        successText=""
        onRefreshState={onRefreshState}
      />
    );
  }
  return (
    <ApiErrorNotice
      error={result.error}
      title={text.title}
      description={text.description}
      action={
        text.reasons.length > 0 ? (
          <ul className="w-full list-disc space-y-0.5 pl-4 text-[13px] text-muted-foreground">
            {text.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : null
      }
    />
  );
}
