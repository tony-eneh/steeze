import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { API_URL, ApiResponse } from './api';

/** The fields of GET /settings/public that the site shows. */
export interface PublicSettings {
  commissionPercentage: number;
  returnCourierFee: number;
  returnWindowDays: number;
  deliveryFee: number;
}

/**
 * Today's values. Prerendered pages are built with these, so the HTML is
 * right even before (or without) the API answering. Keep them in line with
 * SETTING_DEFAULTS in apps/api/src/modules/settings/settings.service.ts.
 */
const DEFAULTS: PublicSettings = {
  commissionPercentage: 10,
  returnCourierFee: 2500,
  returnWindowDays: 2,
  deliveryFee: 0
};

const naira = new Intl.NumberFormat('en-NG', { maximumFractionDigits: 2 });

/** "₦2,500" */
export function formatNaira(amount: number): string {
  return `₦${naira.format(amount)}`;
}

/** "2 days", "1 day" */
export function formatDays(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

/**
 * Commission, return courier fee, return window and delivery fee. Starts with
 * the defaults and, in the browser only, refreshes once from the API so an
 * admin change shows up without a redeploy.
 */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly values = signal<PublicSettings>(DEFAULTS);

  /** 10 */
  readonly commissionRate = computed(() => this.values().commissionPercentage);
  /** "10%" */
  readonly commission = computed(() => `${this.values().commissionPercentage}%`);
  /** "₦2,500" */
  readonly returnFee = computed(() => formatNaira(this.values().returnCourierFee));
  /** 2 */
  readonly windowDays = computed(() => this.values().returnWindowDays);
  /** "2 days" */
  readonly window = computed(() => formatDays(this.values().returnWindowDays));
  /** "2 calendar days" */
  readonly calendarWindow = computed(() => {
    const days = this.values().returnWindowDays;
    return `${days} calendar ${days === 1 ? 'day' : 'days'}`;
  });
  /** "2-day", as in "the 2-day window" */
  readonly windowAdjective = computed(() => `${this.values().returnWindowDays}-day`);
  /** Flat delivery fee in naira; 0 means customers pay no delivery fee. */
  readonly deliveryFee = computed(() => this.values().deliveryFee);

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) {
      return;
    }

    inject(HttpClient)
      .get<ApiResponse<Partial<PublicSettings>>>(`${API_URL}/settings/public`)
      .subscribe({
        next: (res) => this.values.set(sanitize(res?.data)),
        // Keep the defaults; the numbers on the page are still today's.
        error: () => undefined
      });
  }
}

/** Use each number only if it is plausible; otherwise keep that default. */
function sanitize(data: Partial<PublicSettings> | undefined): PublicSettings {
  const pick = (key: keyof PublicSettings, min: number, max: number): number => {
    const value = data?.[key];
    return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
      ? value
      : DEFAULTS[key];
  };

  return {
    commissionPercentage: pick('commissionPercentage', 0, 100),
    returnCourierFee: pick('returnCourierFee', 0, 1_000_000),
    returnWindowDays: pick('returnWindowDays', 1, 60),
    deliveryFee: pick('deliveryFee', 0, 1_000_000)
  };
}
