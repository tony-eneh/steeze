import { MEASUREMENT_GROUPS } from '../models/account.models';

export interface MeasurementRow {
  label: string;
  value: string;
}

export interface MeasurementSection {
  title: string;
  rows: MeasurementRow[];
}

const LABELS = new Map(
  MEASUREMENT_GROUPS.flatMap((group) =>
    group.fields.map((field) => [field.key, field.label] as const)
  )
);

// Bookkeeping fields that mean nothing to a tailor.
const HIDDEN_KEYS = new Set([
  'id',
  '_id',
  '__v',
  'email',
  'createdAt',
  'updatedAt',
  'userId'
]);

/**
 * Turns a measurement record (Open Tailor's own shape, or an order's
 * snapshot of it) into readable sections. Nested objects become their own
 * section instead of rendering as "[object Object]".
 */
export function measurementSections(
  record: unknown
): MeasurementSection[] {
  if (!record || typeof record !== 'object') {
    return [];
  }

  const source = record as Record<string, unknown>;
  const unit = typeof source['unit'] === 'string' ? source['unit'] : '';
  const sections: MeasurementSection[] = [];
  const general: MeasurementRow[] = [];

  for (const [key, value] of Object.entries(source)) {
    if (HIDDEN_KEYS.has(key) || value === null || value === undefined) {
      continue;
    }

    if (typeof value === 'object' && !Array.isArray(value)) {
      const rows = flatten(value as Record<string, unknown>, unit);
      if (rows.length) {
        sections.push({
          title: key === 'measurements' ? 'Measurements' : labelFor(key),
          rows
        });
      }
      continue;
    }

    general.push({ label: labelFor(key), value: formatValue(key, value, '') });
  }

  return general.length
    ? [{ title: 'Details', rows: general }, ...sections]
    : sections;
}

function flatten(
  values: Record<string, unknown>,
  unit: string,
  prefix = ''
): MeasurementRow[] {
  const rows: MeasurementRow[] = [];

  for (const [key, value] of Object.entries(values)) {
    if (HIDDEN_KEYS.has(key) || value === null || value === undefined || value === '') {
      continue;
    }

    const label = prefix ? `${prefix}: ${labelFor(key)}` : labelFor(key);

    if (typeof value === 'object' && !Array.isArray(value)) {
      rows.push(...flatten(value as Record<string, unknown>, unit, label));
      continue;
    }

    rows.push({ label, value: formatValue(key, value, unit) });
  }

  return rows;
}

function formatValue(key: string, value: unknown, unit: string): string {
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).join(', ');
  }
  if (typeof value === 'number' && unit && key !== 'unit') {
    return `${value} ${unit}`;
  }
  return String(value);
}

/** waistToKneeLength becomes "Waist to knee" when there is no written label. */
export function labelFor(key: string): string {
  const known = LABELS.get(key);
  if (known) {
    return known;
  }

  const words = key
    .replace(/(Circle|Length)$/, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
