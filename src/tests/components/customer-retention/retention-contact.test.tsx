import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RetentionContactDialog } from '@/features/customer-retention/components/RetentionContactDialog';
import { toPriorityClientRowView } from '@/features/customer-retention/model/priority-client-view';
import { timeoutFailure } from '@/lib/errors/api-errors';
import { RETENTION_IDS } from '@/tests/mocks/fastify/fixtures/retention';
import { httpError, ok } from '@/tests/support/fixtures';
import { renderWithQuery } from '@/tests/support/render';
import { priorityClientFixture } from '@/tests/support/retention-fixtures';

const actions = vi.hoisted(() => ({ recordRetentionContactAction: vi.fn() }));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('@/features/customer-retention/api/retention.actions', () => actions);
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const CONFIRMATION =
  'Confirma que se realizó previamente una acción de contacto o retención para esta reserva. El sistema registrará la gestión, pero no enviará comunicaciones automáticamente.';

function rowFor(reservationId: string, modelKey = 'random_forest_full_v1') {
  return toPriorityClientRowView(priorityClientFixture(reservationId, { modelKey }), {
    backHref: '/customer-retention?modelKey=random_forest_full_v1',
  });
}

async function openDialog(reservationId: string = RETENTION_IDS.pendingRf, modelKey?: string) {
  const user = userEvent.setup();
  const row = rowFor(reservationId, modelKey);
  renderWithQuery(
    <RetentionContactDialog
      reservationId={row.reservationId}
      context={row.context}
      confirmation={row.confirmation}
      request={row.contactRequest}
    />,
  );
  await user.click(screen.getByRole('button', { name: /^Registrar campaña · / }));
  return { user, row, dialog: within(await screen.findByRole('dialog')) };
}

const outcome = (replayed: boolean, contactedAt: string) => ({
  created: !replayed,
  replayed,
  contactedAt,
  retentionStatusLabel: 'Campaña de retención enviada',
  communicationSent: false as const,
});

beforeEach(() => vi.clearAllMocks());

describe('Registro de acciones de retención · confirmación', () => {
  it('muestra los datos de la fila y la aclaración; cancelar o cerrar no escribe', async () => {
    const { user, dialog } = await openDialog();
    for (const [term, value] of [
      ['Cliente', 'Cliente #900000000004001'],
      ['Reserva', `Reserva #${RETENTION_IDS.pendingRf}`],
      ['Sede', 'Sede #7'],
      ['Modelo', 'Random Forest'],
      ['Estimación', '71.00 %'],
      ['Banda relativa', 'Alto (exploratorio)'],
    ]) {
      expect(dialog.getByText(term!).nextElementSibling).toHaveTextContent(value!);
    }
    expect(dialog.getByText('Fecha y hora')).toBeVisible();
    expect(dialog.getByText(CONFIRMATION)).toBeVisible();
    await user.click(dialog.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Registrar campaña · / }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(actions.recordRetentionContactAction).not.toHaveBeenCalled();
  });

  it('confirma con exactamente cliente, modelo y ejecución predictiva de la fila (un solo envío)', async () => {
    let resolve: (value: unknown) => void = () => {};
    actions.recordRetentionContactAction.mockReturnValue(new Promise((done) => (resolve = done)));
    const { user, row, dialog } = await openDialog(
      RETENTION_IDS.sameClientLater,
      'xgboost_full_v1',
    );
    const confirm = dialog.getByRole('button', { name: 'Confirmar registro' });
    await user.click(confirm);
    await user.click(dialog.getByRole('button', { name: 'Registrando…' }));
    expect(actions.recordRetentionContactAction).toHaveBeenCalledTimes(1);
    expect(actions.recordRetentionContactAction).toHaveBeenCalledWith(
      RETENTION_IDS.sameClientLater,
      {
        clientId: '900000000004001',
        modelKey: 'xgboost_full_v1',
        predictionRunId: row.contactRequest?.predictionRunId,
      },
    );
    expect(Object.keys(actions.recordRetentionContactAction.mock.calls[0]?.[1] ?? {})).toHaveLength(
      3,
    );
    resolve(ok(outcome(false, '2026-10-11T14:30:00.000Z'), 201));
    expect(await dialog.findByText('Campaña de retención registrada')).toBeVisible();
  });
});

describe('Registro de acciones de retención · respuestas', () => {
  it.each([
    [201, false, 'Campaña de retención registrada'],
    [200, true, 'La campaña ya estaba registrada'],
  ])(
    'HTTP %i muestra la fecha del servidor y no permite repetir',
    async (status, replayed, title) => {
      actions.recordRetentionContactAction.mockResolvedValue(
        ok(outcome(replayed, '2026-10-10T20:15:00.000Z'), status),
      );
      const { user, dialog } = await openDialog();
      await user.click(dialog.getByRole('button', { name: 'Confirmar registro' }));
      const status_ = await dialog.findByRole('status');
      expect(status_).toHaveTextContent(title);
      expect(status_).toHaveTextContent('Registrada el 10 oct. 2026 · 3:15 p. m.');
      expect(status_).toHaveTextContent('El sistema no envió ninguna comunicación.');
      expect(dialog.queryByRole('button', { name: 'Confirmar registro' })).not.toBeInTheDocument();
      expect(actions.recordRetentionContactAction).toHaveBeenCalledTimes(1);
    },
  );

  it('una reserva con campaña registrada no ofrece una segunda gestión', () => {
    const row = rowFor(RETENTION_IDS.contacted);
    expect(row.retentionStatus).toBe('CAMPAIGN_SENT');
    expect(row.contactRequest).toBeNull();
    renderWithQuery(
      <RetentionContactDialog
        reservationId={row.reservationId}
        context={row.context}
        confirmation={row.confirmation}
        request={row.contactRequest}
      />,
    );
    expect(screen.queryByRole('button', { name: /Registrar campaña/ })).not.toBeInTheDocument();
  });

  it.each([
    [
      httpError(409, 'RETENTION_NOT_ELIGIBLE', {
        reasons: [
          { code: 'PREDICTION_NOT_LATEST', message: 'La predicción indicada no es la última' },
        ],
      }),
      'La estimación mostrada ya no es la vigente',
    ],
    [
      httpError(409, 'RETENTION_NOT_ELIGIBLE', {
        reasons: [
          {
            code: 'APPOINTMENT_OUTSIDE_RETENTION_WINDOW',
            message: 'La cita no está dentro de las próximas 72 horas',
          },
        ],
      }),
      'La cita no está dentro de las próximas 72 horas',
    ],
    [
      httpError(409, 'RETENTION_CONTACT_ALREADY_RECORDED', {
        details: {
          existingContact: {
            contactId: '7',
            contactedAt: '2026-10-10T20:15:00.000Z',
            modelKey: 'xgboost_full_v1',
            predictionRunId: '00000000-0000-4000-8000-000000000001',
          },
        },
      }),
      'Se registró el 10 oct. 2026 · 3:15 p. m. con otra estimación',
    ],
    [httpError(409, 'RESERVATION_CLIENT_MISMATCH'), 'La información de la reserva cambió'],
  ])('conflicto %# se informa sin volver a escribir', async (failure, text) => {
    actions.recordRetentionContactAction.mockResolvedValue(failure);
    const { user, dialog } = await openDialog();
    await user.click(dialog.getByRole('button', { name: 'Confirmar registro' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent(text);
    expect(dialog.queryByRole('button', { name: 'Confirmar registro' })).not.toBeInTheDocument();
    expect(actions.recordRetentionContactAction).toHaveBeenCalledTimes(1);
  });

  it('ante un timeout el resultado es desconocido: solo se vuelve a leer, nunca se repite el POST', async () => {
    actions.recordRetentionContactAction.mockResolvedValue(timeoutFailure());
    const { user, dialog } = await openDialog();
    await user.click(dialog.getByRole('button', { name: 'Confirmar registro' }));
    expect(await dialog.findByRole('alert')).toHaveTextContent('No podemos confirmar si se guardó');
    await user.click(dialog.getByRole('button', { name: 'Actualizar estado' }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalledTimes(1));
    expect(actions.recordRetentionContactAction).toHaveBeenCalledTimes(1);
  });
});
