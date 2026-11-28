import type {
  PrioritySortField,
  RetentionStatus,
} from '@/features/customer-retention/api/retention.contract';

/** Textos de negocio de «Retención de clientes». */

export const RETENTION_TITLE = 'Retención de clientes';

export const RETENTION_STATUS_LABELS: Readonly<Record<RetentionStatus, string>> = {
  PENDING: 'Gestión pendiente',
  CAMPAIGN_SENT: 'Campaña de retención enviada',
};

export const PRIORITY_SORT_LABELS: Readonly<Record<PrioritySortField, string>> = {
  appointmentAt: 'Fecha de la cita',
  probabilityNoShow: 'Estimación (exploratoria)',
};

export const HIGH_BAND_LABEL = 'Alto (exploratorio)';

export const REGISTER_CAMPAIGN_LABEL = 'Registrar campaña';

export const CONTACT_CONFIRMATION =
  'Confirma que se realizó previamente una acción de contacto o retención para esta reserva. El sistema registrará la gestión, pero no enviará comunicaciones automáticamente.';

export const PRIORITY_SCOPE_TEXT =
  'Reservas programadas cuya cita está dentro de las próximas 72 horas y cuya última estimación del modelo elegido se ubica en la banda relativa Alta.';

export const EXPERIMENTAL_POLICY_NOTE =
  'La banda «Alto» es experimental y provisional: orienta la gestión, pero no es una certeza de inasistencia ni una clasificación operativa validada.';

export const EXPORT_SCOPE_NOTE =
  'Se exportarán todas las reservas que cumplen los filtros aplicados, no solo las de esta página. El archivo se genera en el momento de la descarga: la ventana de 72 horas avanza y su contenido puede diferir de lo que ves ahora.';

export const EXCEL_TEXT_NOTE =
  'Para conservar los identificadores largos en Excel, abre el archivo con «Datos › Desde texto/CSV» y define esas columnas como Texto.';
