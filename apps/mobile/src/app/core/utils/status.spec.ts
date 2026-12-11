import { humanize, statusLabel, statusTone } from './status';
import { formatMoney } from '../../shared/pipes/money.pipe';
import { measurementSections } from './measurements';

describe('status labels', () => {
  it('words order statuses for customers and designers', () => {
    expect(statusLabel('PENDING_PAYMENT')).toBe('Awaiting payment');
    expect(statusLabel('PAID', 'designer-order')).toBe('New, needs your answer');
    expect(statusLabel('DELIVERED', 'designer-order')).toBe('Delivered');
    expect(statusLabel('PICKUP_DISPATCHED', 'return')).toContain('Courier');
    expect(statusLabel('PROCESSING', 'withdrawal')).toBe('Sending to bank');
  });

  it('falls back to a readable version of unknown values', () => {
    expect(statusLabel('SOMETHING_NEW')).toBe('Something new');
    expect(humanize('IN_TRANSIT')).toBe('In transit');
    expect(statusLabel(null)).toBe('');
  });

  it('gives each status a tone', () => {
    expect(statusTone('CONFIRMED')).toBe('success');
    expect(statusTone('REJECTED')).toBe('danger');
    expect(statusTone('FAILED', 'withdrawal')).toBe('danger');
  });
});

describe('formatMoney', () => {
  it('formats naira, dropping kobo on whole amounts', () => {
    expect(formatMoney(25000)).toBe('₦25,000');
    expect(formatMoney('1500.50')).toBe('₦1,500.50');
    expect(formatMoney(null)).toBe('');
    expect(formatMoney('abc')).toBe('');
  });
});

describe('measurementSections', () => {
  it('turns nested Open Tailor records into readable rows', () => {
    const sections = measurementSections({
      id: 'm1',
      email: 'ada@example.com',
      gender: 'female',
      unit: 'cm',
      measurements: { waistCircle: 72, bustCircle: 90 }
    });

    expect(sections.map((section) => section.title)).toEqual(['Details', 'Measurements']);
    expect(sections[1].rows).toContain({ label: 'Waist', value: '72 cm' });
    expect(JSON.stringify(sections)).not.toContain('[object Object]');
    expect(JSON.stringify(sections)).not.toContain('ada@example.com');
  });

  it('returns nothing for empty input', () => {
    expect(measurementSections(null)).toEqual([]);
  });
});
