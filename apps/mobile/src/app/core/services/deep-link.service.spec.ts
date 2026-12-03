import { parseAppLink } from './deep-link.service';

describe('parseAppLink', () => {
  it('reads the payment return link', () => {
    expect(parseAppLink('steeze://payment?reference=STZ-123&trxref=STZ-123')).toEqual({
      kind: 'payment',
      reference: 'STZ-123'
    });
  });

  it('falls back to trxref, and to no reference at all', () => {
    expect(parseAppLink('steeze://payment?trxref=ABC')).toEqual({
      kind: 'payment',
      reference: 'ABC'
    });
    expect(parseAppLink('steeze://payment')).toEqual({ kind: 'payment', reference: null });
  });

  it('reads order links', () => {
    expect(parseAppLink('steeze://orders/3f2a-uuid')).toEqual({
      kind: 'order',
      orderId: '3f2a-uuid'
    });
  });

  it('reads the same paths on the Steeze website', () => {
    expect(
      parseAppLink('https://steeze.joypinness.com/payment/callback?reference=R1')
    ).toEqual({ kind: 'payment', reference: 'R1' });
    expect(parseAppLink('https://steeze.joypinness.com/orders/abc')).toEqual({
      kind: 'order',
      orderId: 'abc'
    });
  });

  it('ignores anything else', () => {
    expect(parseAppLink('https://example.com/orders/abc')).toBeNull();
    expect(parseAppLink('steeze://orders')).toBeNull();
    expect(parseAppLink('steeze://unknown/thing')).toBeNull();
    expect(parseAppLink('not a url')).toBeNull();
  });
});
