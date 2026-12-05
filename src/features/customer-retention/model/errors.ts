import { reasonMessage } from '@/features/prediction-models/model/validation-messages';
import type { ApiError } from '@/lib/api/result';
import { formatLimaDateTime } from '@/lib/dates/lima';

/**
 * Textos de la gestión de retención para los conflictos del registro. Los motivos de
 * inelegibilidad los decide el backend; los ligados a la banda usan los textos centralizados.
 */
export interface RetentionErrorText {
  title?: string;
  description?: string;
  /** Motivos funcionales del backend (409 RETENTION_NOT_ELIGIBLE). */
  reasons: string[];
}

const PREDICTION_NOT_LATEST = 'PREDICTION_NOT_LATEST';

export function retentionErrorText(error: ApiError): RetentionErrorText {
  const reasons = error.reasons.map(reasonMessage);
  switch (error.code) {
    case 'RETENTION_NOT_ELIGIBLE':
      if (error.reasons.some((reason) => reason.code === PREDICTION_NOT_LATEST)) {
        return {
          title: 'La estimación mostrada ya no es la vigente',
          description:
            'Existe una estimación más reciente para esta reserva. Actualizamos el listado: revísala antes de registrar la gestión.',
          reasons: [],
        };
      }
      return {
        title: 'La reserva ya no cumple las condiciones',
        description:
          'No se registró la gestión. Actualizamos el listado con la información vigente.',
        reasons,
      };
    case 'RETENTION_CONTACT_ALREADY_RECORDED': {
      const contact = error.details?.existingContact;
      return {
        title: 'La gestión ya estaba registrada',
        description: contact
          ? `Se registró el ${formatLimaDateTime(contact.contactedAt)} con otra estimación. No se modificó ni se volvió a registrar.`
          : 'Se registró antes con otra estimación. No se modificó ni se volvió a registrar.',
        reasons: [],
      };
    }
    case 'PERSISTENCE_UNAVAILABLE':
      return {
        title: 'Gestión de retención no disponible por ahora',
        description:
          'No podemos consultar ni registrar la gestión en este momento. Intenta nuevamente.',
        reasons: [],
      };
    default:
      return { reasons };
  }
}
