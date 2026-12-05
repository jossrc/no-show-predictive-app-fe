import type { Metadata } from 'next';
import { connection } from 'next/server';

import { PageHeader } from '@/components/shared/PageHeader';
import { getImportFileLimits } from '@/features/reservation-import/api/reservation-import.server';
import { ImportGuide } from '@/features/reservation-import/components/ImportGuide';
import { ReservationImportWorkspace } from '@/features/reservation-import/components/ReservationImportWorkspace';
import { IMPORT_TITLE } from '@/features/reservation-import/model/import-view';

export const metadata: Metadata = { title: IMPORT_TITLE };

/**
 * Incorporación de reservas desde archivos CSV o Excel. La lectura del límite local ocurre en el
 * servidor; el procesamiento solo se inicia por una acción explícita y no genera predicciones.
 * No existe historial de lotes: el resultado se muestra únicamente tras procesar.
 */
export default async function ReservationImportPage() {
  // El límite y el modo de datos se leen en cada solicitud (nunca quedan fijados en el build).
  await connection();
  const { maxFileBytes } = getImportFileLimits();
  return (
    <>
      <PageHeader
        title={IMPORT_TITLE}
        description="Incorpora nuevas reservas desde un archivo CSV o Excel. Cada fila se valida por separado: las válidas se incorporan y las demás se informan con su motivo."
      />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0">
          <ReservationImportWorkspace maxFileBytes={maxFileBytes} />
        </div>
        <div className="min-w-0">
          <ImportGuide />
        </div>
      </div>
    </>
  );
}
