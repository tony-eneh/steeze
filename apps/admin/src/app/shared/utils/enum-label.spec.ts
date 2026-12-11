import { enumLabel, statusTone } from './enum-label';

describe('enumLabel', () => {
  it('names known statuses', () => {
    expect(enumLabel('READY_FOR_PICKUP')).toBe('Ready for pickup');
    expect(enumLabel('HELD_IN_ESCROW')).toBe('Held in escrow');
  });

  it('humanises unknown values', () => {
    expect(enumLabel('SOME_NEW_STATUS')).toBe('Some new status');
    expect(enumLabel(undefined)).toBe('');
  });

  it('picks the tone by kind', () => {
    expect(statusTone('PAID', 'withdrawal')).toBe('success');
    expect(statusTone('PAID', 'order')).toBe('info');
    expect(statusTone('DISPUTED')).toBe('danger');
  });
});
