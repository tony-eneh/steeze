import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs/operators';
import { ApiConfigService } from './api-config.service';
import { ApiResponse, Paginated } from '../models/api.models';
import { AppNotification } from '../models/engagement.models';
import { toParams } from '../http/params';

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  /** Unread count for badges; refreshed by refreshUnreadCount(). */
  readonly unreadCount = signal(0);

  constructor(
    private readonly http: HttpClient,
    private readonly apiConfig: ApiConfigService
  ) {}

  /** The API wraps this list: `body.data` is { data, meta }. */
  list(options: { page?: number; limit?: number; isRead?: boolean } = {}) {
    return this.http.get<ApiResponse<Paginated<AppNotification>>>(
      `${this.apiConfig.baseUrl}/notifications`,
      { params: toParams(options) }
    );
  }

  refreshUnreadCount(): void {
    this.http
      .get<ApiResponse<{ unreadCount: number }>>(
        `${this.apiConfig.baseUrl}/notifications/unread-count`
      )
      .subscribe({
        next: ({ data }) => this.unreadCount.set(data?.unreadCount ?? 0),
        error: () => undefined
      });
  }

  markAsRead(id: string) {
    return this.http
      .patch<ApiResponse<AppNotification>>(
        `${this.apiConfig.baseUrl}/notifications/${id}/read`,
        {}
      )
      .pipe(tap(() => this.unreadCount.update((count) => Math.max(0, count - 1))));
  }

  markAllAsRead() {
    return this.http
      .patch<ApiResponse<{ count: number }>>(
        `${this.apiConfig.baseUrl}/notifications/read-all`,
        {}
      )
      .pipe(tap(() => this.unreadCount.set(0)));
  }
}
