import { Skeleton } from '@/components/ui/skeleton';

export default function ReservationImportLoading() {
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">Cargando la importación de reservas…</span>
      <div aria-hidden="true">
        <div className="mb-7 space-y-2.5">
          <Skeleton className="h-8 w-72" />
          <Skeleton className="h-4 w-96 max-w-full" />
        </div>
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
      </div>
    </div>
  );
}
