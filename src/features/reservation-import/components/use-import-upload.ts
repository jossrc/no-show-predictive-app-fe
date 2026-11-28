'use client';

import { type RefObject, useRef, useState } from 'react';

import {
  type ImportResult,
  importResultSchema,
} from '@/features/reservation-import/api/import.contract';
import type { ImportAttempt } from '@/features/reservation-import/model/import-view';
import {
  checkImportFile,
  importFileProblemMessage,
} from '@/features/reservation-import/validation/import-file';
import type { ApiResult } from '@/lib/api/result';
import { readRouteResult } from '@/lib/api/route-result';
import { networkFailure } from '@/lib/errors/api-errors';
import { RESERVATION_IMPORT_UPLOAD_PATH } from '@/lib/routes';

/** Envío único del archivo; un fallo de red o una respuesta no interpretable no se reintenta. */
async function uploadFile(file: File): Promise<ApiResult<ImportResult>> {
  const form = new FormData();
  form.append('file', file, file.name);
  try {
    const response = await fetch(RESERVATION_IMPORT_UPLOAD_PATH, {
      method: 'POST',
      body: form,
      cache: 'no-store',
      credentials: 'same-origin',
    });
    return await readRouteResult(response, importResultSchema);
  } catch {
    return networkFailure();
  }
}

/**
 * Estado de la selección y del procesamiento. Un único envío a la vez (sin duplicados ni
 * reintentos automáticos). El archivo solo vive en memoria: nunca se guarda en el navegador.
 */
export function useImportUpload(
  inputRef: RefObject<HTMLInputElement | null>,
  maxFileBytes: number,
) {
  const inFlight = useRef(false);
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState<ImportAttempt | null>(null);

  const clearInput = () => {
    if (inputRef.current) inputRef.current.value = '';
  };

  const select = (files: FileList | null) => {
    if (files && files.length > 1) {
      setFile(null);
      setProblem('Selecciona un único archivo.');
      return;
    }
    const next = files?.[0] ?? null;
    if (!next) clearInput();
    const found = next ? checkImportFile(next, maxFileBytes) : null;
    setFile(next);
    setProblem(found ? importFileProblemMessage(found, maxFileBytes) : null);
  };

  const submit = async () => {
    const found = checkImportFile(file, maxFileBytes);
    if (found || !file) {
      setProblem(importFileProblemMessage(found ?? 'MISSING', maxFileBytes));
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    const result = await uploadFile(file);
    inFlight.current = false;
    setPending(false);
    setAttempt((previous) => ({ id: (previous?.id ?? 0) + 1, fileName: file.name, result }));
    // Un resultado confirmado libera la selección para evitar reprocesar el mismo archivo.
    if (result.ok) {
      setFile(null);
      clearInput();
    }
  };

  return { file, problem, pending, attempt, select, submit };
}
