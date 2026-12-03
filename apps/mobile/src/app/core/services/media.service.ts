import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiConfigService } from './api-config.service';
import { ApiResponse } from '../models/api.models';
import { UploadedAsset } from '../models/designer.models';

/** The folders POST /media/upload accepts. */
export type MediaFolder = 'designs' | 'fabrics' | 'avatars' | 'banners' | 'returns';

@Injectable({ providedIn: 'root' })
export class MediaService {
  constructor(
    private readonly http: HttpClient,
    private readonly apiConfig: ApiConfigService
  ) {}

  /**
   * Uploads an image and returns its hosted URL. Run the file through
   * prepareImageForUpload first: the API refuses anything over 5 MB.
   */
  upload(file: File, folder: MediaFolder) {
    const body = new FormData();
    body.append('file', file);
    body.append('folder', folder);

    return this.http.post<ApiResponse<UploadedAsset>>(
      `${this.apiConfig.baseUrl}/media/upload`,
      body
    );
  }
}
