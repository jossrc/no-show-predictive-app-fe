import { Download } from 'lucide-react';

import { SectionCard } from '@/components/shared/SectionCard';
import { Button } from '@/components/ui/button';
import {
  IMPORT_INSTRUCTIONS,
  IMPORT_TEMPLATES,
  OPTIONAL_IMPORT_COLUMNS,
  REQUIRED_IMPORT_COLUMNS,
} from '@/features/reservation-import/model/import-contract';

function ColumnList({ columns }: { columns: readonly string[] }) {
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1.5">
      {columns.map((column) => (
        <li key={column}>
          <code className="rounded-md border bg-surface-subtle px-1.5 py-0.5 font-mono text-xs break-all">
            {column}
          </code>
        </li>
      ))}
    </ul>
  );
}

/**
 * Instrucciones breves y plantillas sintéticas del contrato de importación de la aplicación
 * (copias exactas de las del backend). No son archivos oficiales del sistema de agendamiento.
 */
export function ImportGuide() {
  return (
    <SectionCard
      title="Plantillas y formato"
      description="Plantillas de ejemplo con datos sintéticos, preparadas para el formato de importación de esta aplicación. No son archivos oficiales del sistema de agendamiento."
    >
      <div className="space-y-4 text-[13px]">
        <div className="flex flex-wrap gap-2">
          {IMPORT_TEMPLATES.map((template) => (
            <Button key={template.href} asChild variant="outline" size="sm">
              <a href={template.href} download={template.filename}>
                <Download aria-hidden="true" />
                Plantilla {template.format}
              </a>
            </Button>
          ))}
        </div>
        <ul className="list-disc space-y-1 pl-4 text-pretty text-muted-foreground">
          {IMPORT_INSTRUCTIONS.map((instruction) => (
            <li key={instruction}>{instruction}</li>
          ))}
        </ul>
        <details className="group rounded-lg border bg-surface-subtle px-3.5 py-2.5">
          <summary className="cursor-pointer font-medium text-foreground marker:text-muted-foreground">
            Columnas del archivo
          </summary>
          <div className="mt-3 space-y-3">
            <div>
              <p className="text-muted-foreground">Obligatorias</p>
              <ColumnList columns={REQUIRED_IMPORT_COLUMNS} />
            </div>
            <div>
              <p className="text-muted-foreground">Opcionales</p>
              <ColumnList columns={OPTIONAL_IMPORT_COLUMNS} />
            </div>
            <p className="text-xs text-muted-foreground">
              Otras columnas se ignoran y no se almacenan.
            </p>
          </div>
        </details>
      </div>
    </SectionCard>
  );
}
