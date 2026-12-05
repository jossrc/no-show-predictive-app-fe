'use client';

import { ErrorState } from '@/components/shared/ErrorState';

export default function ReservationImportError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <ErrorState
      title="No pudimos mostrar la importación de reservas"
      digest={error.digest}
      onRetry={retry}
    />
  );
}
