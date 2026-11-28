'use client';

import { ErrorState } from '@/components/shared/ErrorState';

export default function CustomerRetentionError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <ErrorState
      title="No pudimos mostrar la retención de clientes"
      digest={error.digest}
      onRetry={retry}
    />
  );
}
