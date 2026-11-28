import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ImportGuide } from '@/features/reservation-import/components/ImportGuide';
import { ReservationImportWorkspace } from '@/features/reservation-import/components/ReservationImportWorkspace';
import { MIB } from '@/features/reservation-import/model/limits';
import { httpError } from '@/tests/support/fixtures';
import { renderWithQuery } from '@/tests/support/render';
import { importResultFixture } from '@/tests/support/retention-fixtures';

const fetchMock = vi.fn();

function file(name: string, content = 'DiaryGID\n1\n') {
  return new File([content], name);
}

function setup() {
  const user = userEvent.setup({ applyAccept: false });
  renderWithQuery(<ReservationImportWorkspace maxFileBytes={5 * MIB} />);
  const input = screen.getByLabelText(/Selecciona o arrastra un archivo/);
  const process = () => screen.getByRole('button', { name: /Procesar archivo|Procesando/ });
  return { user, input, process };
}

async function importWith(response: Response) {
  fetchMock.mockResolvedValue(response);
  const { user, input, process } = setup();
  await user.upload(input, file('reservas.csv'));
  await user.click(process());
  return within(await screen.findByRole('region', { name: 'Resultado del procesamiento' }));
}

const success = (status: Parameters<typeof importResultFixture>[0]) =>
  Response.json({ ok: true, status: 201, data: importResultFixture(status), requestId: 'r1' });

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('Importación · selección y envío', () => {
  it('admite CSV y XLSX, muestra nombre y tamaño, permite quitarlo y rechaza otros formatos', async () => {
    const { user, input, process } = setup();
    await user.upload(input, file('reservas.xlsx', 'x'.repeat(2048)));
    expect(screen.getByText('reservas.xlsx')).toBeVisible();
    expect(screen.getByText('2 KB')).toBeVisible();
    expect(process()).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Quitar reservas.xlsx' }));
    expect(screen.queryByText('reservas.xlsx')).not.toBeInTheDocument();
    expect(process()).toBeDisabled();

    for (const name of ['reservas.xls', 'reservas.xlsm', 'reservas.txt']) {
      await user.upload(input, file(name));
      expect(screen.getByRole('alert')).toHaveTextContent('Formato no admitido');
      expect(process()).toBeDisabled();
    }
    await user.upload(input, file('reservas.csv'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(process()).toBeEnabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('envía un único archivo en el campo «file», sin duplicados ni progreso ficticio', async () => {
    let resolve: (response: Response) => void = () => {};
    fetchMock.mockReturnValue(new Promise((done) => (resolve = done)));
    const { user, input, process } = setup();
    await user.upload(input, file('reservas.csv'));
    await user.click(process());
    await user.click(process());
    expect(process()).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Procesando el archivo');
    expect(screen.queryByText(/\d+ ?%/)).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/reservation-import/upload');
    expect(init.method).toBe('POST');
    const form = init.body as FormData;
    expect([...form.keys()]).toEqual(['file']);
    expect((form.get('file') as File).name).toBe('reservas.csv');
    resolve(success('COMPLETED'));
    expect(await screen.findByText('Procesado: todas las filas fueron incorporadas')).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('Importación · resultados', () => {
  it('importación completa: conteos del backend y enlaces al detalle de las reservas aceptadas', async () => {
    const result = await importWith(success('COMPLETED'));
    expect(result.getByText('Procesados').nextElementSibling).toHaveTextContent('2');
    expect(result.getByText('Aceptados').nextElementSibling).toHaveTextContent('2');
    expect(result.getByText('Rechazados').nextElementSibling).toHaveTextContent('0');
    expect(result.getByText(/Procesado el 23 nov\. 2026 · 10:00 a\. m\./)).toBeVisible();
    const link = result.getByRole('link', { name: /Ver detalle de Reserva #900000000951001/ });
    expect(link).toHaveAttribute('href', '/reservations/900000000951001');
    expect(link).toHaveAttribute('target', '_blank');
    expect(result.queryByText('Filas rechazadas')).not.toBeInTheDocument();
    expect(result.getByText(/La importación no genera estimaciones/)).toBeVisible();
  });

  it.each([
    ['COMPLETED_WITH_REJECTIONS', 'Procesado con filas rechazadas', 1],
    ['NO_ROWS_ACCEPTED', 'Procesado sin filas incorporadas', 0],
  ] as const)(
    '%s: rechazos por fila con varios motivos y resumen agrupado',
    async (status, label, links) => {
      const result = await importWith(success(status));
      expect(result.getByText(label)).toBeVisible();
      const table = within(result.getByRole('table', { name: 'Filas rechazadas y sus motivos' }));
      const rows = table.getAllByRole('row').slice(1);
      expect(rows).toHaveLength(3); // fila 4 con dos motivos + fila 5
      expect(rows[0]).toHaveTextContent('#900000000951003');
      expect(rows[0]).toHaveTextContent('La sede no existe');
      expect(rows[1]).toHaveTextContent('El cliente no existe');
      expect(rows[2]).toHaveTextContent('Sin identificador');
      expect(rows[2]).toHaveTextContent('Fila completa');
      expect(result.getByText('Rechazados').nextElementSibling).toHaveTextContent('2');
      expect(result.getAllByText('1 fila')).toHaveLength(3);
      expect(result.getByText(/la suma de filas por motivo puede superar/)).toBeVisible();
      expect(result.getByText(/Observaciones/)).toBeVisible();
      expect(result.queryAllByRole('link', { name: /Ver detalle/ })).toHaveLength(links * 2);
    },
  );

  it('diferencia errores generales del archivo y resultados no confirmados', async () => {
    const columns = ['DiaryGCreated', 'DiaryZoneIDs'];
    const failure = httpError(422, 'MISSING_REQUIRED_COLUMNS', {
      message: 'Faltan columnas obligatorias del contrato de importación',
      details: { columns },
    });
    const invalid = await importWith(Response.json(failure, { status: 422 }));
    expect(invalid.getByRole('alert')).toHaveTextContent('El archivo no se procesó');
    expect(invalid.getByRole('alert')).toHaveTextContent('Faltan columnas obligatorias');
    for (const column of columns) expect(invalid.getByText(column)).toBeVisible();
    expect(invalid.queryByText('Aceptados')).not.toBeInTheDocument();
    expect(invalid.queryByText(/no genera estimaciones/)).not.toBeInTheDocument();

    // El archivo sigue seleccionado tras un error del archivo: un nuevo intento pierde la conexión.
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await userEvent.setup().click(screen.getAllByRole('button', { name: 'Procesar archivo' })[0]!);
    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'No pudimos confirmar el resultado del procesamiento',
      ),
    );
    expect(screen.getByRole('alert')).not.toHaveTextContent(/rechaz/);
  });

  it('presenta plantillas sintéticas, instrucciones y encabezados obligatorios', () => {
    render(<ImportGuide />);
    expect(screen.getByRole('link', { name: /Plantilla CSV/ })).toHaveAttribute(
      'href',
      '/templates/reservation_import_v1_template.csv',
    );
    expect(screen.getByRole('link', { name: /Plantilla Excel/ })).toHaveAttribute(
      'download',
      'reservation_import_v1_template.xlsx',
    );
    expect(screen.getByText(/No son archivos oficiales del sistema de agendamiento/)).toBeVisible();
    for (const column of [
      'DiaryGID',
      'DiaryGCreated',
      'DiaryZoneIDs',
      'cantidad_reprogramaciones',
    ]) {
      expect(screen.getByText(column)).toBeInTheDocument();
    }
    expect(screen.getByText(/horario de Lima/)).toBeVisible();
  });
});
