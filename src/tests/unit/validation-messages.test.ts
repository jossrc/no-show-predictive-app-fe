import { describe, expect, it } from 'vitest';

import * as messages from '@/features/prediction-models/model/validation-messages';

const NON_PRODUCT_WORDING =
  /experimental|exploratori|provisional|no validad|pendiente de validaci|research|tesis|sprint|HU-\d/i;

function texts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'function') return [];
  if (value && typeof value === 'object') return Object.values(value).flatMap(texts);
  return [];
}

describe('Mensajes centralizados de validación y disponibilidad', () => {
  it('ningún texto presenta el sistema como experimental, provisional o académico', () => {
    const all = [
      ...texts(messages),
      ...texts(messages.validationMessages('pending_validation')),
      ...texts(messages.validationMessages('approved')),
      ...texts(messages.bandPolicyUnavailable('Random Forest')),
    ];
    expect(all.length).toBeGreaterThan(10);
    for (const text of all) expect(text).not.toMatch(NON_PRODUCT_WORDING);
  });

  it('por defecto usa el estado conservador que informa el backend (pending_validation)', () => {
    expect(messages.CURRENT_RISK_POLICY_STATUS).toBe('pending_validation');
    expect(messages.validationMessages()).toBe(messages.validationMessages('pending_validation'));
    expect(messages.validationMessages().highBandNotice).toMatch(/no es una certeza/);
  });

  it('las bandas se muestran por nivel, sin la etiqueta técnica del backend', () => {
    expect(messages.relativeBandLabel('HIGH')).toBe('Alto');
    expect(messages.relativeBandLabel('LOW')).toBe('Bajo');
  });

  it('los motivos de banda usan el texto propio; los demás conservan el del backend', () => {
    expect(
      messages.reasonMessage({ code: 'PREDICTION_NOT_HIGH', message: 'texto del backend' }),
    ).toBe('La banda relativa de la estimación no es Alta');
    expect(
      messages.reasonMessage({ code: 'APPOINTMENT_NOT_FUTURE', message: 'La cita ya comenzó' }),
    ).toBe('La cita ya comenzó');
  });
});
