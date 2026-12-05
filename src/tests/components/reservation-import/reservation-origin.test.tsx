import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  reservationDetailSchema,
  reservationListItemSchema,
} from '@/features/reservations/api/contract';
import { ReservationFacts } from '@/features/reservations/components/ReservationFacts';
import { ReservationsTable } from '@/features/reservations/components/ReservationsTable';
import { toReservationRowView } from '@/features/reservations/model/row-view';
import { detailFixture, listItemFixture, MOCK_IDS, ok } from '@/tests/support/fixtures';

const CONTEXT = {
  selectedModelKey: 'random_forest_full_v1',
  listHref: '/reservations',
  catalog: null,
};

/** Respuesta de un backend anterior a la importación (sin campos de procedencia). */
function withoutOrigin<T extends object>(item: T) {
  return Object.fromEntries(
    Object.entries(item).filter(([key]) => key !== 'origin' && key !== 'importBatchId'),
  );
}

describe('Reservas · procedencia de las reservas importadas', () => {
  it('interpreta origin/importBatchId sin romper el listado de reservas originales ni anteriores', () => {
    const source = listItemFixture(MOCK_IDS.availableBoth);
    const imported = reservationListItemSchema.parse({
      ...source,
      reservationId: '900000000951001',
      origin: 'IMPORT',
      importBatchId: '6f0d8a52-6b0e-4b8f-9a63-2d7b8f2a1c11',
    });
    // Respuesta de un backend sin importación: la ausencia NO se interpreta como SOURCE.
    const legacy = reservationListItemSchema.parse(withoutOrigin(source));
    expect(legacy.origin).toBeUndefined();
    expect(() => reservationListItemSchema.parse({ ...source, origin: 'MANUAL' })).toThrow();

    const rows = [source, imported, { ...legacy, reservationId: '900000000001099' }].map((item) =>
      toReservationRowView(item, CONTEXT),
    );
    expect(rows.map((row) => row.imported)).toEqual([false, true, false]);
    render(<ReservationsTable rows={rows} caption="Reservas" />);
    const body = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(body).toHaveLength(3);
    expect(within(body[1]!).getByText('Importada')).toBeVisible();
    expect(within(body[0]!).queryByText('Importada')).not.toBeInTheDocument();
    expect(within(body[2]!).queryByText('Importada')).not.toBeInTheDocument();
  });

  it('el detalle muestra el origen solo cuando el backend lo informa', () => {
    const source = detailFixture(MOCK_IDS.availableBoth);
    const imported = reservationDetailSchema.parse({
      ...source,
      origin: 'IMPORT',
      importBatchId: null,
    });
    const { unmount } = render(<ReservationFacts detail={ok(imported)} />);
    expect(screen.getByText('Origen').nextElementSibling).toHaveTextContent(
      'Importación de archivo',
    );
    expect(screen.getByText(/se incorporó desde un archivo/)).toBeVisible();
    unmount();

    render(<ReservationFacts detail={ok(reservationDetailSchema.parse(withoutOrigin(source)))} />);
    expect(screen.queryByText('Origen')).not.toBeInTheDocument();
    expect(screen.getByText('Cliente')).toBeVisible();
  });
});
