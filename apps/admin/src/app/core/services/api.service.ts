import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { ApiResponse, Paged, PaginationMeta } from '../models/api.types';

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

/**
 * Thin wrapper over HttpClient for the Steeze API.
 *
 * Envelope rule (see apps/api/src/common/interceptors/transform.interceptor.ts):
 * - most endpoints answer `{ success, data, message }`: use `getData`.
 * - `/orders`, `/returns`, `/payouts/withdrawals`, `/designs` and
 *   `/ratings/users/:id` answer a FLAT list `{ success, data: [], meta }`:
 *   use `getPage`.
 * - `/admin/*` lists are NESTED `{ success, data: { data: [], meta } }`:
 *   use `getData<Paged<T>>`.
 */
@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private readonly baseUrl = environment.apiUrl;

  constructor(private http: HttpClient) {}

  get<T>(path: string, params?: QueryParams): Observable<ApiResponse<T>> {
    return this.http.get<ApiResponse<T>>(`${this.baseUrl}/${path}`, {
      params: this.toParams(params)
    });
  }

  getData<T>(path: string, params?: QueryParams): Observable<T> {
    return this.get<T>(path, params).pipe(map((response) => response.data));
  }

  /** A flat list: `body.data` is the array and `body.meta` the pagination. */
  getPage<T, M extends PaginationMeta = PaginationMeta>(
    path: string,
    params?: QueryParams
  ): Observable<Paged<T, M>> {
    return this.get<T[]>(path, params).pipe(
      map((response) => ({
        data: response.data ?? [],
        meta: (response.meta ?? emptyMeta(response.data?.length ?? 0)) as M
      }))
    );
  }

  post<T>(path: string, body: unknown): Observable<ApiResponse<T>> {
    return this.http.post<ApiResponse<T>>(`${this.baseUrl}/${path}`, body);
  }

  postData<T>(path: string, body: unknown): Observable<T> {
    return this.post<T>(path, body).pipe(map((response) => response.data));
  }

  patch<T>(path: string, body: unknown): Observable<ApiResponse<T>> {
    return this.http.patch<ApiResponse<T>>(`${this.baseUrl}/${path}`, body);
  }

  patchData<T>(path: string, body: unknown): Observable<T> {
    return this.patch<T>(path, body).pipe(map((response) => response.data));
  }

  delete<T>(path: string, body?: unknown): Observable<ApiResponse<T>> {
    return this.http.delete<ApiResponse<T>>(`${this.baseUrl}/${path}`, { body });
  }

  private toParams(params?: QueryParams): HttpParams | undefined {
    if (!params) {
      return undefined;
    }

    let httpParams = new HttpParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value === undefined || value === null || value === '') {
        return;
      }

      httpParams = httpParams.set(key, String(value));
    });

    return httpParams;
  }
}

function emptyMeta(count: number): PaginationMeta {
  return { page: 1, limit: count, total: count, totalPages: 1 };
}
