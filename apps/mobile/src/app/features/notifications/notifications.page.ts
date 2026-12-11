import { Component } from '@angular/core';
import {
  InfiniteScrollCustomEvent,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonItem,
  IonLabel,
  IonList,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { NotificationsService } from '../../core/services/notifications.service';
import { AppNotification } from '../../core/models/engagement.models';
import { notificationTarget } from '../../core/utils/notification-links';
import { readApiError } from '../../core/services/api-error';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

const PAGE_SIZE = 20;

const TYPE_ICONS: Record<string, string> = {
  ORDER_UPDATE: 'receipt-outline',
  PAYMENT_UPDATE: 'card-outline',
  RATING_RECEIVED: 'star-outline',
  RETURN_UPDATE: 'return-down-back-outline',
  SYSTEM: 'notifications-outline'
};

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonItem,
    IonLabel,
    IonList,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
    DatePipe,
    EmptyStateComponent,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './notifications.page.html',
  styleUrl: './notifications.page.scss'
})
export class NotificationsPage {
  readonly unreadCount = this.notificationsService.unreadCount;

  notifications: AppNotification[] = [];
  page = 1;
  hasMore = false;
  isLoading = true;
  errorMessage = '';

  private request?: Subscription;

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly router: Router
  ) {}

  ionViewWillEnter(): void {
    this.reload();
  }

  iconFor(type: string): string {
    return TYPE_ICONS[type] ?? 'notifications-outline';
  }

  refresh(event: RefresherCustomEvent): void {
    this.reload(() => void event.target.complete());
  }

  reload(done?: () => void): void {
    this.page = 1;
    this.fetch(false, done);
    this.notificationsService.refreshUnreadCount();
  }

  loadMore(event: InfiniteScrollCustomEvent): void {
    this.page += 1;
    this.fetch(true, () => void event.target.complete());
  }

  /** Marks the notification read, then opens what it is about. */
  open(notification: AppNotification): void {
    if (!notification.isRead) {
      notification.isRead = true;
      this.notificationsService.markAsRead(notification.id).subscribe({
        error: () => (notification.isRead = false)
      });
    }

    const target = notificationTarget(notification.data);
    if (target) {
      void this.router.navigate(target);
    }
  }

  markAllAsRead(): void {
    this.notificationsService.markAllAsRead().subscribe({
      next: () => {
        this.notifications = this.notifications.map((item) => ({
          ...item,
          isRead: true
        }));
      }
    });
  }

  private fetch(append: boolean, done?: () => void): void {
    this.request?.unsubscribe();
    this.isLoading = true;
    this.errorMessage = '';

    this.request = this.notificationsService
      .list({ page: this.page, limit: PAGE_SIZE })
      .subscribe({
        next: ({ data: result }) => {
          const items = result?.data ?? [];
          this.notifications = append ? [...this.notifications, ...items] : items;
          this.hasMore = !!result && result.meta.page < result.meta.totalPages;
          this.isLoading = false;
          done?.();
        },
        error: (error) => {
          this.errorMessage = readApiError(error, 'Unable to load notifications.');
          this.isLoading = false;
          done?.();
        }
      });
  }
}
