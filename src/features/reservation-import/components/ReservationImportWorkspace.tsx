'use client';

import { LoaderCircle } from 'lucide-react';
import { useRef } from 'react';

import { SectionCard } from '@/components/shared/SectionCard';
import { Button } from '@/components/ui/button';
import { ImportFilePicker } from '@/features/reservation-import/components/ImportFilePicker';
import { ImportOutcomeView } from '@/features/reservation-import/components/ImportOutcomeView';
import { useImportUpload } from '@/features/reservation-import/components/use-import-upload';

/**
 * Selección, validación preliminar y procesamiento EXPLÍCITO de un archivo. Durante la carga se
 * bloquean el botón y la selección (sin envíos duplicados ni progreso ficticio).
 */
export function ReservationImportWorkspace({ maxFileBytes }: { maxFileBytes: number }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useImportUpload(inputRef, maxFileBytes);
  const { file, problem, pending, attempt } = upload;

  return (
    <div className="space-y-5">
      <SectionCard
        title="Archivo de reservas"
        description="El archivo se procesa al confirmar. Las filas válidas se incorporan y las inválidas se informan individualmente."
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void upload.submit();
          }}
          noValidate
          aria-label="Importar reservas"
          aria-busy={pending}
        >
          <ImportFilePicker
            inputRef={inputRef}
            file={file}
            problem={problem}
            maxFileBytes={maxFileBytes}
            disabled={pending}
            onSelect={upload.select}
          />
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              El servicio de reservas valida el contenido y su propio límite de filas.
            </p>
            <Button
              type="submit"
              disabled={!file || Boolean(problem) || pending}
              aria-busy={pending}
            >
              {pending && <LoaderCircle aria-hidden="true" className="animate-spin" />}
              {pending ? 'Procesando…' : 'Procesar archivo'}
            </Button>
          </div>
          <p
            role="status"
            aria-live="polite"
            className="mt-3 text-[13px] text-muted-foreground empty:hidden"
          >
            {pending
              ? 'Procesando el archivo. Según su tamaño puede tardar unos minutos; no cierres esta pantalla.'
              : ''}
          </p>
        </form>
      </SectionCard>
      {attempt && <ImportOutcomeView key={attempt.id} attempt={attempt} />}
    </div>
  );
}
