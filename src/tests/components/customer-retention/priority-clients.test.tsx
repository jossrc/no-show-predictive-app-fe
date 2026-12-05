import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PriorityClientsResults } from '@/features/customer-retention/components/PriorityClientsResults';
import { RetentionFilters } from '@/features/customer-retention/components/RetentionFilters';
import { parseRetentionParams } from '@/features/customer-retention/model/query';
import { networkFailure } from '@/lib/errors/api-errors';
import { REPEATED_CLIENT_ID, RETENTION_IDS } from '@/tests/mocks/fastify/fixtures/retention';
import { httpError, ok } from '@/tests/support/fixtures';
import { renderWithQuery } from '@/tests/support/render';
import { priorityListFixture } from '@/tests/support/retention-fixtures';

const server = vi.hoisted(() => ({ listPriorityClients: vi.fn() }));
const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
vi.mock('@/features/customer-retention/api/retention.server', () => server);
vi.mock('@/features/customer-retention/api/retention.actions', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const query = (raw: Record<string, string> = {}) => parseRetentionParams(raw).query;
const table = () => within(screen.getByRole('table'));
const rowOf = (reservationId: string) =>
  table()
    .getAllByRole('row')
    .find((row) => row.textContent?.includes(`Reserva #${reservationId}`));

async function renderList(raw: Record<string, string> = {}) {
  renderWithQuery(await PriorityClientsResults({ query: query(raw) }));
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());

describe('Clientes prioritarios · datos por reserva', () => {
  it('muestra cliente, reserva, fecha, sede, modelo, estimación, banda y gestión sin agrupar por cliente', async () => {
    server.listPriorityClients.mockResolvedValue(ok(priorityListFixture()));
    await renderList();
    expect(table().getAllByRole('row')).toHaveLength(6); // encabezado + 5 reservas Alto (RF)
    const repeated = table().getAllByText(`Cliente #${REPEATED_CLIENT_ID}`);
    expect(repeated).toHaveLength(2); // dos citas del mismo cliente: dos filas
    const first = within(rowOf(RETENTION_IDS.pendingRf)!);
    expect(first.getByText('Sede #7')).toBeVisible();
    expect(first.getByText('Alto')).toBeVisible();
    expect(first.getByText('Random Forest · 71.00 %')).toBeVisible();
    expect(first.getByText('Gestión pendiente')).toBeVisible();
    expect(first.getByText(/12 oct\. 2026 · 9:30 a\. m\./)).toBeVisible();
    expect(first.getByRole('button', { name: /^Registrar campaña · / })).toBeVisible();
    const detail = first.getByRole('link', {
      name: `Ver detalle de Reserva #${RETENTION_IDS.pendingRf}`,
    });
    const back = new URL(detail.getAttribute('href') ?? '', 'http://x').searchParams.get('back');
    expect(back).toBe('/customer-retention?modelKey=random_forest_full_v1');

    const contacted = within(rowOf(RETENTION_IDS.contacted)!);
    expect(contacted.getByText('Campaña de retención enviada')).toBeVisible();
    expect(contacted.getByText(/^Registrada el /)).toBeVisible();
    expect(contacted.queryByRole('button', { name: /Registrar campaña/ })).not.toBeInTheDocument();
    expect(within(rowOf(RETENTION_IDS.imported)!).getByText('Importada')).toBeVisible();
    expect(
      screen.getByText(/orienta la priorización; no es una certeza de inasistencia/),
    ).toBeVisible();
    expect(screen.queryByText(/riesgo (alto|medio|bajo)$/i)).not.toBeInTheDocument();
  });

  it('cada modelo se consulta por separado (sin combinar ni elegir el mayor)', async () => {
    server.listPriorityClients.mockResolvedValue(
      ok(priorityListFixture({ modelKey: 'xgboost_full_v1' })),
    );
    await renderList({ modelKey: 'xgboost_full_v1' });
    expect(server.listPriorityClients).toHaveBeenCalledWith(
      expect.objectContaining({ modelKey: 'xgboost_full_v1', cursor: null }),
    );
    expect(table().getAllByRole('row')).toHaveLength(4);
    expect(within(rowOf(RETENTION_IDS.xgbOnly)!).getByText('XGBoost · 69.00 %')).toBeVisible();
    expect(rowOf(RETENTION_IDS.pendingRf)).toBeUndefined(); // banda Media en XGBoost
  });
});

describe('Clientes prioritarios · filtros y paginación', () => {
  it('pagina con cursor opaco conservando filtros y vuelve a la primera página ante INVALID_CURSOR', async () => {
    const page = priorityListFixture({ limit: '2', clinicId: '7' });
    server.listPriorityClients.mockResolvedValue(ok(page));
    await renderList({ limit: '2', clinicId: '7' });
    const next = screen.getByRole('link', { name: /Siguiente/ });
    const url = new URL(next.getAttribute('href') ?? '', 'http://x');
    expect(url.searchParams.get('cursor')).toBe(page.pagination.nextCursor);
    expect(url.searchParams.get('clinicId')).toBe('7');
    expect(url.searchParams.get('limit')).toBe('2');

    server.listPriorityClients.mockResolvedValue(httpError(422, 'INVALID_CURSOR'));
    await renderList({ limit: '2', clinicId: '7', cursor: 'otro' });
    expect(screen.getByRole('link', { name: 'Ir a la primera página' })).toHaveAttribute(
      'href',
      '/customer-retention?modelKey=random_forest_full_v1&clinicId=7&limit=2',
    );
  });

  it('al aplicar filtros navega a una URL nueva sin cursor', async () => {
    const user = userEvent.setup();
    renderWithQuery(<RetentionFilters initial={query({ clinicId: '7' })} />);
    await user.selectOptions(screen.getByLabelText('Modelo'), 'xgboost_full_v1');
    await user.selectOptions(screen.getByLabelText('Estado de gestión'), 'PENDING');
    await user.selectOptions(screen.getByLabelText('Ordenar por'), 'probabilityNoShow');
    await user.click(screen.getByRole('button', { name: 'Aplicar filtros' }));
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith(
        '/customer-retention?modelKey=xgboost_full_v1&clinicId=7&retentionStatus=PENDING&sort=probabilityNoShow',
      ),
    );
  });
});

describe('Clientes prioritarios · estados diferenciados', () => {
  it.each([
    ['sin registros', { clinicId: '5' }, {}, 'No hay clientes prioritarios'],
    ['sin política vigente', { clinicId: '998' }, {}, 'Clasificación por bandas no disponible'],
    [
      'almacén no disponible',
      { clinicId: '997' },
      {},
      'No es posible identificar clientes prioritarios',
    ],
  ])('%s', async (_, params, overrides, title) => {
    server.listPriorityClients.mockResolvedValue(ok(priorityListFixture(params, overrides)));
    await renderList(params);
    expect(screen.getByText(title)).toBeVisible();
    for (const other of [
      'No hay clientes prioritarios',
      'Clasificación por bandas no disponible',
    ]) {
      if (other !== title) expect(screen.queryByText(other)).not.toBeInTheDocument();
    }
  });

  it.each([
    [httpError(503, 'PERSISTENCE_UNAVAILABLE'), 'Estimaciones no disponibles por ahora'],
    [networkFailure(), 'No pudimos cargar los clientes prioritarios'],
    [httpError(400, 'REQUEST_VALIDATION_ERROR'), 'No pudimos completar la consulta'],
  ])('error de la API: %#', async (failure, title) => {
    server.listPriorityClients.mockResolvedValue(failure);
    await renderList();
    expect(screen.getByRole('alert')).toHaveTextContent(title);
    expect(screen.queryByText('No hay clientes prioritarios')).not.toBeInTheDocument();
  });
});

describe('Exportar CSV desde el listado', () => {
  it('descarga el CSV con el nombre del backend o informa el error JSON sin descargar', async () => {
    const user = userEvent.setup();
    const createObjectURL = vi.fn(() => 'blob:csv');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    server.listPriorityClients.mockResolvedValue(ok(priorityListFixture({ clinicId: '7' })));
    await renderList({ clinicId: '7', limit: '10' });

    fetchMock.mockResolvedValueOnce(
      new Response('﻿"ID cliente"\r\n', {
        headers: {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': 'attachment; filename="clientes-prioritarios-retencion_rf.csv"',
        },
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Exportar CSV' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      '/customer-retention/export?modelKey=random_forest_full_v1&sort=appointmentAt&direction=asc&clinicId=7',
    );
    expect(click.mock.contexts[0]).toHaveProperty(
      'download',
      'clientes-prioritarios-retencion_rf.csv',
    );

    fetchMock.mockResolvedValueOnce(
      Response.json(
        { ok: false, error: httpError(503, 'SOURCE_DATA_UNAVAILABLE').error },
        { status: 503 },
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Exportar CSV' }));
    expect(await screen.findByText('No pudimos exportar el listado')).toBeVisible();
    expect(click).toHaveBeenCalledTimes(1);
  });
});
