import { PostHog } from 'posthog-node';
import { captureServerEvent, setAnalyticsClient } from './analytics';

jest.mock('posthog-node', () => ({
  PostHog: jest.fn().mockImplementation(() => ({
    captureImmediate: jest.fn().mockResolvedValue(undefined),
  })),
}));

describe('captureServerEvent', () => {
  afterEach(() => setAnalyticsClient(undefined));

  it('sends nothing without a client', () => {
    setAnalyticsClient(null);
    expect(() =>
      captureServerEvent('user-1', 'escrow_paid', { order_id: 'o-1' }),
    ).not.toThrow();
  });

  describe('client creation', () => {
    const env = { ...process.env };
    afterEach(() => {
      process.env = { ...env };
      (PostHog as unknown as jest.Mock).mockClear();
    });

    it('is off under NODE_ENV=test even with a key', () => {
      process.env.POSTHOG_KEY = 'phc_test';
      process.env.NODE_ENV = 'test';
      captureServerEvent('user-1', 'escrow_paid');
      expect(PostHog).not.toHaveBeenCalled();
    });

    it('is off without a key', () => {
      delete process.env.POSTHOG_KEY;
      process.env.NODE_ENV = 'production';
      captureServerEvent('user-1', 'escrow_paid');
      expect(PostHog).not.toHaveBeenCalled();
    });

    it('starts with a key outside tests', () => {
      process.env.POSTHOG_KEY = 'phc_test';
      process.env.NODE_ENV = 'production';
      captureServerEvent('user-1', 'escrow_paid', { order_id: 'o-1' });
      expect(PostHog).toHaveBeenCalledWith(
        'phc_test',
        expect.objectContaining({ host: 'https://us.i.posthog.com' }),
      );
    });
  });

  it('tags the event with site and surface', () => {
    const captureImmediate = jest.fn().mockResolvedValue(undefined);
    setAnalyticsClient({ captureImmediate });

    captureServerEvent('user-1', 'order_released', {
      order_id: 'o-1',
      trigger: 'auto',
    });

    expect(captureImmediate).toHaveBeenCalledWith({
      distinctId: 'user-1',
      event: 'order_released',
      properties: {
        order_id: 'o-1',
        trigger: 'auto',
        site: 'steeze.joypinness.com',
        surface: 'api',
      },
    });
  });

  it('skips events without a distinct id', () => {
    const captureImmediate = jest.fn().mockResolvedValue(undefined);
    setAnalyticsClient({ captureImmediate });
    captureServerEvent('', 'escrow_paid');
    expect(captureImmediate).not.toHaveBeenCalled();
  });

  it('never throws when the send fails', async () => {
    const captureImmediate = jest.fn().mockRejectedValue(new Error('down'));
    setAnalyticsClient({ captureImmediate });
    expect(() => captureServerEvent('user-1', 'escrow_paid')).not.toThrow();
    await new Promise((resolve) => setImmediate(resolve));
  });
});
