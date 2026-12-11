import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';
import { ApiConfigService } from './api-config.service';
import { ApiResponse } from '../models/api.models';
import { PublicSettings } from '../models/engagement.models';

/** Matches the API's defaults, for when the settings cannot be fetched. */
const FALLBACK: PublicSettings = {
  commissionPercentage: 10,
  returnCourierFee: 2500,
  autoConfirmDays: 2,
  returnWindowDays: 2,
  deliveryFee: 0,
  currency: 'NGN'
};

/** Platform settings: delivery fee, return window. Fetched once per run. */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  private cached?: Observable<PublicSettings>;

  constructor(
    private readonly http: HttpClient,
    private readonly apiConfig: ApiConfigService
  ) {}

  getPublic(): Observable<PublicSettings> {
    this.cached ??= this.http
      .get<ApiResponse<PublicSettings>>(`${this.apiConfig.baseUrl}/settings/public`)
      .pipe(
        map(({ data }) => ({ ...FALLBACK, ...data })),
        catchError(() => {
          this.cached = undefined;
          return of(FALLBACK);
        }),
        shareReplay(1)
      );
    return this.cached;
  }
}
