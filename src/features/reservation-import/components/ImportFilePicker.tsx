'use client';

import { FileSpreadsheet, Upload, X } from 'lucide-react';
import { type DragEvent, type RefObject, useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { formatFileSize } from '@/features/reservation-import/model/limits';
import { IMPORT_ACCEPT } from '@/features/reservation-import/validation/import-file';
import { cn } from '@/lib/utils';

interface Props {
  inputRef: RefObject<HTMLInputElement | null>;
  file: File | null;
  /** Mensaje de la validación preliminar (extensión, tamaño…). */
  problem: string | null;
  maxFileBytes: number;
  disabled: boolean;
  /** Archivos elegidos o soltados (se admite uno); null al quitar la selección. */
  onSelect: (files: FileList | null) => void;
}

/**
 * Selección de UN archivo `.csv` o `.xlsx`, con arrastrar y soltar opcional. El control nativo
 * sigue siendo el punto de acceso por teclado y lector de pantalla (la zona es su etiqueta).
 */
export function ImportFilePicker({
  inputRef,
  file,
  problem,
  maxFileBytes,
  disabled,
  onSelect,
}: Props) {
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const [dragging, setDragging] = useState(false);

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragging(false);
    if (!disabled) onSelect(event.dataTransfer.files);
  };

  const describedBy = [hintId, problem ? errorId : null].filter(Boolean).join(' ');
  return (
    <div className="space-y-3">
      <label
        htmlFor={inputId}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed bg-surface-subtle px-4 py-7 text-center transition-colors',
          'has-focus-visible:ring-3 has-focus-visible:ring-ring/50 has-disabled:cursor-not-allowed has-disabled:opacity-60',
          dragging ? 'border-primary bg-accent/60' : 'hover:bg-accent/40',
        )}
      >
        <Upload aria-hidden="true" className="size-5 text-muted-foreground" />
        <span className="text-sm font-medium">Selecciona o arrastra un archivo</span>
        <span id={hintId} className="text-xs text-muted-foreground">
          CSV (.csv) o Excel (.xlsx) · hasta {formatFileSize(maxFileBytes)}
        </span>
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={IMPORT_ACCEPT}
          disabled={disabled}
          aria-describedby={describedBy}
          aria-invalid={problem ? true : undefined}
          className="sr-only"
          onChange={(event) => onSelect(event.target.files)}
        />
      </label>
      {file && (
        <SelectedFile
          file={file}
          disabled={disabled}
          onReplace={() => inputRef.current?.click()}
          onRemove={() => onSelect(null)}
        />
      )}
      {problem && (
        <p id={errorId} role="alert" className="text-[13px] text-destructive">
          {problem}
        </p>
      )}
    </div>
  );
}

function SelectedFile({
  file,
  disabled,
  onReplace,
  onRemove,
}: {
  file: File;
  disabled: boolean;
  onReplace: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border bg-card px-3.5 py-2.5">
      <FileSpreadsheet aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 text-[13px]">
        <p className="font-medium break-all">{file.name}</p>
        <p className="text-xs text-muted-foreground tabular-nums">{formatFileSize(file.size)}</p>
      </div>
      <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onReplace}>
        Cambiar
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled}
        aria-label={`Quitar ${file.name}`}
        onClick={onRemove}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}
