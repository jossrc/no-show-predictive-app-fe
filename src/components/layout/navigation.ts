import {
  OPERATIONAL_PATH,
  RESERVATION_IMPORT_PATH,
  RESERVATIONS_PATH,
  RETENTION_PATH,
} from '@/lib/routes';

/**
 * Módulos operativos disponibles; el detalle se alcanza por navegación contextual.
 * `shortLabel` se usa en pantallas angostas. No se muestran módulos inexistentes.
 */
export const navigationItems = [
  { href: RESERVATIONS_PATH, label: 'Reservas', shortLabel: 'Reservas' },
  { href: OPERATIONAL_PATH, label: 'Optimización operativa', shortLabel: 'Optimización' },
  { href: RETENTION_PATH, label: 'Retención de clientes', shortLabel: 'Retención' },
  { href: RESERVATION_IMPORT_PATH, label: 'Importación de reservas', shortLabel: 'Importación' },
] as const;
