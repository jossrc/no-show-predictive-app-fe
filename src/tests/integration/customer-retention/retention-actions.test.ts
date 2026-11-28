// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { timeoutFailure } from '@/lib/errors/api-errors';

const mocks = vi.hoisted(() => ({ refresh: vi.fn(), recordRetentionContact: vi.fn() }));
vi.mock('next/cache', () => ({ refresh: mocks.refresh }));
vi.mock('@/features/customer-retention/api/retention.server', () => ({
  recordRetentionContact: mocks.recordRetentionContact,
}));

const { recordRetentionContactAction } =
  await import('@/features/customer-retention/api/retention.actions');
const { httpError, ok } = await import('@/tests/support/fixtures');

const ID = '900000000003101';
const VALID = {
  clientId: '900000000004001',
  modelKey: 'random_forest_full_v1',
  predictionRunId: '00000000-0000-4000-8000-000000003101',
};

beforeEach(() => vi.clearAllMocks());

describe('Server Action de retención', () => {
  it.each([
    ['abc', VALID],
    [ID, { ...VALID, clientId: 900000000004001 }],
    [ID, { ...VALID, predictionRunId: 'run-1' }],
    [ID, { ...VALID, modelKey: 'ensemble' }],
    [ID, { ...VALID, contactedAt: '2026-10-11T15:00:00.000Z' }],
  ])('rechaza %s / %o sin contactar al backend', async (id, body) => {
    const result = await recordRetentionContactAction(id, body);
    expect(!result.ok && result.error.code).toBe('INVALID_INPUT');
    expect(mocks.recordRetentionContact).not.toHaveBeenCalled();
    expect(mocks.refresh).not.toHaveBeenCalled();
  });

  it('201/200 usan la fecha del servidor y refrescan; los conflictos y timeouts solo releen', async () => {
    const data = {
      replayed: true,
      contactedAt: '2026-10-10T20:15:00.000Z',
      retentionStatusLabel: 'Campaña de retención enviada',
      communicationSent: false,
    };
    mocks.recordRetentionContact.mockResolvedValue(ok(data, 200));
    const replayed = await recordRetentionContactAction(ID, VALID);
    expect(replayed.ok && replayed.data).toEqual({ created: false, ...data });
    expect(mocks.recordRetentionContact).toHaveBeenCalledWith(ID, VALID);

    for (const failure of [httpError(409, 'RETENTION_NOT_ELIGIBLE'), timeoutFailure()]) {
      mocks.recordRetentionContact.mockResolvedValueOnce(failure);
      expect((await recordRetentionContactAction(ID, VALID)).ok).toBe(false);
    }
    expect(mocks.refresh).toHaveBeenCalledTimes(3);
    expect(mocks.recordRetentionContact).toHaveBeenCalledTimes(3); // sin reintentos
  });
});
