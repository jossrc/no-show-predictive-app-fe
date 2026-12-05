'use client';

import { Download, LoaderCircle } from 'lucide-react';
import { useRef, useState } from 'react';

import { ApiErrorNotice } from '@/components/shared/ApiErrorNotice';
import { Button } from '@/components/ui/button';
import type { ApiError } from '@/lib/api/result';
import { readRouteFailure } from '@/lib/api/route-result';
import { networkFailure } from '@/lib/errors/api-errors';

const FALLBACK_FILENAME = 'clientes-prioritarios-retencion.csv';
const SAFE_FILENAME = /^[A-Za-z0-9._-]{1,200}\.csv$/;

/** Conserva el nombre definido por el backend si es seguro; si no, usa uno genérico. */
export function filenameFromDisposition(disposition: string | null): string {
  const match = /filename="([^"]+)"/i.exec(disposition ?? '');
  const name = match?.[1];
  return name && SAFE_FILENAME.test(name) ? name : FALLBACK_FILENAME;
}

function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  // Se libera después de que el navegador inicie la descarga.
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

type ExportState =
  | { kind: 'idle' }
  | { kind: 'pending' }
  | { kind: 'done'; filename: string }
  | { kind: 'error'; error: ApiError };

/**
 * «Exportar CSV»: solicita el archivo al Route Handler propio con los filtros aplicados. Se usa
 * `fetch` (no un enlace directo) para distinguir el CSV de un error JSON e informarlo en pantalla;
 * un error nunca se descarga como archivo. Sin reintentos automáticos.
 */
export function ExportPriorityClientsButton({ href }: { href: string }) {
  const [state, setState] = useState<ExportState>({ kind: 'idle' });
  const inFlight = useRef(false);

  const run = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setState({ kind: 'pending' });
    try {
      const response = await fetch(href, {
        cache: 'no-store',
        credentials: 'same-origin',
        headers: { Accept: 'text/csv, application/json' },
      });
      const type = response.headers.get('content-type') ?? '';
      if (response.ok && type.startsWith('text/csv')) {
        const filename = filenameFromDisposition(response.headers.get('content-disposition'));
        saveFile(await response.blob(), filename);
        setState({ kind: 'done', filename });
      } else {
        setState({ kind: 'error', error: (await readRouteFailure(response)).error });
      }
    } catch {
      setState({ kind: 'error', error: networkFailure().error });
    } finally {
      inFlight.current = false;
    }
  };

  const pending = state.kind === 'pending';
  return (
    <div className="flex flex-col items-end gap-2">
      <Button variant="outline" size="sm" onClick={run} disabled={pending} aria-busy={pending}>
        {pending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" />
        ) : (
          <Download aria-hidden="true" />
        )}
        {pending ? 'Exportando…' : 'Exportar CSV'}
      </Button>
      <p role="status" aria-live="polite" className="sr-only">
        {state.kind === 'done' ? `Descarga iniciada: ${state.filename}` : ''}
      </p>
      {state.kind === 'error' && (
        <ApiErrorNotice
          error={state.error}
          title="No pudimos exportar el listado"
          className="w-full max-w-md text-left"
        />
      )}
    </div>
  );
}
