import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiConfigService } from './api-config.service';
import { ApiResponse, ListResponse } from '../models/api.models';
import {
  DesignDetail,
  DesignFilters,
  DesignSummary
} from '../models/design.models';
import { toParams } from '../http/params';

@Injectable({ providedIn: 'root' })
export class DesignsService {
  constructor(
    private readonly http: HttpClient,
    private readonly apiConfig: ApiConfigService
  ) {}

  /** Published designs by verified designers (a flat list). */
  listDesigns(filters: DesignFilters) {
    return this.http.get<ListResponse<DesignSummary>>(
      `${this.apiConfig.baseUrl}/designs`,
      { params: toParams(filters) }
    );
  }

  getDesign(id: string) {
    return this.http.get<ApiResponse<DesignDetail>>(
      `${this.apiConfig.baseUrl}/designs/${id}`
    );
  }
}
