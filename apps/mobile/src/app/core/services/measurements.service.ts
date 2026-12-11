import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiConfigService } from './api-config.service';
import { ApiResponse } from '../models/api.models';
import {
  MeasurementGender,
  MeasurementLinkResult,
  MeasurementRecord,
  MeasurementUnit
} from '../models/account.models';

export interface CreateMeasurementPayload {
  /** Must be the account's own email or its linked Open Tailor email. */
  email?: string;
  gender: MeasurementGender;
  unit?: MeasurementUnit;
  measurements?: Record<string, number>;
}

export type UpdateMeasurementPayload = Partial<
  Omit<CreateMeasurementPayload, 'email'>
>;

@Injectable({ providedIn: 'root' })
export class MeasurementsService {
  constructor(
    private readonly http: HttpClient,
    private readonly apiConfig: ApiConfigService
  ) {}

  /**
   * Links an Open Tailor email. The account's own verified email links at
   * once (`linked: true`); any other gets a 6-digit code to confirm.
   */
  linkEmail(openTailorEmail: string) {
    return this.http.post<ApiResponse<MeasurementLinkResult>>(
      `${this.apiConfig.baseUrl}/measurements/link`,
      { openTailorEmail }
    );
  }

  confirmLink(openTailorEmail: string, code: string) {
    return this.http.post<ApiResponse<MeasurementLinkResult>>(
      `${this.apiConfig.baseUrl}/measurements/link/confirm`,
      { openTailorEmail, code }
    );
  }

  getMine() {
    return this.http.get<ApiResponse<MeasurementRecord>>(
      `${this.apiConfig.baseUrl}/measurements/mine`
    );
  }

  create(payload: CreateMeasurementPayload) {
    return this.http.post<ApiResponse<MeasurementRecord>>(
      `${this.apiConfig.baseUrl}/measurements/create`,
      payload
    );
  }

  update(payload: UpdateMeasurementPayload) {
    return this.http.put<ApiResponse<MeasurementRecord>>(
      `${this.apiConfig.baseUrl}/measurements/update`,
      payload
    );
  }
}
