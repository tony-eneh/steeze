import { Component } from '@angular/core';
import {
  InfiniteScrollCustomEvent,
  IonButton,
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
  IonThumbnail,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { OrdersService } from '../../core/services/orders.service';
import { OrderSummary } from '../../core/models/order.models';
import { primaryImageUrl } from '../../core/utils/images';
import { readApiError } from '../../core/services/api-error';
import { MoneyPipe } from '../../shared/pipes/money.pipe';
import { StatusPillComponent } from '../../shared/components/status-pill/status-pill.component';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { ErrorStateComponent } from '../../shared/components/error-state/error-state.component';
import { ListSkeletonComponent } from '../../shared/components/list-skeleton/list-skeleton.component';

const PAGE_SIZE = 20;

@Component({
  selector: 'app-orders',
  standalone: true,
  imports: [
    IonButton,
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
    IonThumbnail,
    IonTitle,
    IonToolbar,
    DatePipe,
    RouterLink,
    MoneyPipe,
    StatusPillComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    ListSkeletonComponent
  ],
  templateUrl: './orders.page.html',
  styleUrl: './orders.page.scss'
})
export class OrdersPage {
  orders: OrderSummary[] = [];
  page = 1;
  hasMore = false;
  isLoading = true;
  errorMessage = '';

  private request?: Subscription;

  constructor(private readonly ordersService: OrdersService) {}

  /** Back from payment or an order, statuses may have moved on. */
  ionViewWillEnter(): void {
    this.reload();
  }

  ionViewWillLeave(): void {
    this.request?.unsubscribe();
  }

  thumbnail(order: OrderSummary): string | null {
    return primaryImageUrl(order.design?.images);
  }

  refresh(event: RefresherCustomEvent): void {
    this.reload(() => void event.target.complete());
  }

  reload(done?: () => void): void {
    this.page = 1;
    this.fetch(false, done);
  }

  loadMore(event: InfiniteScrollCustomEvent): void {
    this.page += 1;
    this.fetch(true, () => void event.target.complete());
  }

  private fetch(append: boolean, done?: () => void): void {
    this.request?.unsubscribe();
    this.isLoading = true;
    this.errorMessage = '';

    this.request = this.ordersService
      .listOrders({ page: this.page, limit: PAGE_SIZE })
      .subscribe({
        next: ({ data, meta }) => {
          this.orders = append ? [...this.orders, ...data] : data;
          this.hasMore = meta.page < meta.totalPages;
          this.isLoading = false;
          done?.();
        },
        error: (error) => {
          this.errorMessage = readApiError(error, 'Unable to load your orders right now.');
          this.isLoading = false;
          done?.();
        }
      });
  }
}
