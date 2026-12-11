import { UserRole } from './auth.models';

/** GET /users/me. */
export interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string | null;
  avatarUrl?: string | null;
  role: UserRole;
  isEmailVerified: boolean;
  isActive: boolean;
  openTailorEmail?: string | null;
}

/** PATCH /users/me. An empty phone string clears the number. */
export interface UpdateProfilePayload {
  firstName?: string;
  lastName?: string;
  phone?: string;
}

export interface Address {
  id: string;
  label?: string | null;
  street: string;
  city: string;
  state: string;
  country: string;
  postalCode?: string | null;
  isDefault: boolean;
}

export interface AddressPayload {
  label?: string;
  street: string;
  city: string;
  state: string;
  country?: string;
  postalCode?: string;
  isDefault?: boolean;
}

export type MeasurementGender = 'male' | 'female' | 'other';
export type MeasurementUnit = 'cm' | 'inch';

/** A measurement record as Open Tailor stores it. */
export interface MeasurementRecord {
  id?: string;
  email?: string;
  gender?: MeasurementGender | string;
  unit?: MeasurementUnit | string;
  measurements?: Record<string, unknown> | null;
  [key: string]: unknown;
}

/** POST /measurements/link and /link/confirm. */
export interface MeasurementLinkResult {
  linked: boolean;
  codeSent?: boolean;
  email?: string;
  expiresInMinutes?: number;
  user?: { id: string; email: string; openTailorEmail: string | null };
  measurements?: MeasurementRecord | null;
}

/** The fields Open Tailor accepts, grouped the way a tailor reads them. */
export const MEASUREMENT_GROUPS: Array<{
  title: string;
  fields: Array<{ key: string; label: string }>;
}> = [
  {
    title: 'Upper body',
    fields: [
      { key: 'shoulderToShoulderLength', label: 'Shoulder to shoulder' },
      { key: 'neckCircle', label: 'Neck' },
      { key: 'highBustCircle', label: 'High bust' },
      { key: 'bustCircle', label: 'Bust or chest' },
      { key: 'bustTipsLength', label: 'Bust tips' },
      { key: 'bicepsCircle', label: 'Biceps' }
    ]
  },
  {
    title: 'Torso',
    fields: [
      { key: 'waistCircle', label: 'Waist' },
      { key: 'hipCircle', label: 'Hip' },
      { key: 'centerBackLength', label: 'Centre back' },
      { key: 'crossBackLength', label: 'Cross back' }
    ]
  },
  {
    title: 'Arms',
    fields: [
      { key: 'shoulderToBicepsLength', label: 'Shoulder to biceps' },
      { key: 'shoulderToElbowLength', label: 'Shoulder to elbow' },
      { key: 'shoulderToWristLength', label: 'Sleeve (shoulder to wrist)' },
      { key: 'elbowCircle', label: 'Elbow' },
      { key: 'wristCircle', label: 'Wrist' }
    ]
  },
  {
    title: 'Legs',
    fields: [
      { key: 'waistToKneeLength', label: 'Waist to knee' },
      { key: 'waistToAnkleLength', label: 'Waist to ankle' },
      { key: 'inseamLength', label: 'Inseam' },
      { key: 'outseamLength', label: 'Outseam' },
      { key: 'thighCircle', label: 'Thigh' },
      { key: 'kneeCircle', label: 'Knee' },
      { key: 'calfCircle', label: 'Calf' },
      { key: 'ankleCircle', label: 'Ankle' }
    ]
  },
  {
    title: 'Other',
    fields: [
      { key: 'heightLength', label: 'Height' },
      { key: 'headCircle', label: 'Head' }
    ]
  }
];
